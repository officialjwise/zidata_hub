import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Order, OrderChannel } from './entities/order.entity';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrderQueryDto } from './dto/order-query.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { CatalogService } from '../catalog/catalog.service';
import { RedisService } from '../../redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { SavedRecipientsService } from '../users/saved-recipients.service';
import { WalletService } from '../wallet/wallet.service';
import { Wallet } from '../wallet/entities/wallet.entity';
import {
  LedgerCategory,
  LedgerDirection,
} from '../wallet/entities/wallet-ledger.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { generateTransactionReference } from '../../common/utils/reference-generator';
import { validateGhanaianPhone } from '../../common/utils/phone-validator';
import { OrderStatus } from '../../common/constants/order-status.enum';
import {
  PaginatedResponseDto,
  PaginationMetaDto,
} from '../../common/dto/pagination.dto';

const IDEMPOTENCY_CACHE_TTL = 86400; // 24 hours

/**
 * Mask a Ghanaian local 10-digit phone for the public ticker.
 * "0241234567" → "024***4567".
 */
function maskGhPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return digits;
  const local =
    digits.length === 10 && digits.startsWith('0')
      ? digits
      : digits.startsWith('233')
        ? '0' + digits.slice(3)
        : digits;
  if (local.length < 7) return local;
  return `${local.slice(0, 3)}***${local.slice(-4)}`;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly catalogService: CatalogService,
    private readonly redisService: RedisService,
    private readonly auditService: AuditService,
    private readonly walletService: WalletService,
    private readonly savedRecipientsService: SavedRecipientsService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Creates an order with full idempotency protection.
   */
  async createOrder(
    dto: CreateOrderDto,
    userId: string | null,
  ): Promise<Order> {
    const idempotencyRedisKey = `idempotency:order:${dto.idempotencyKey}`;

    const cachedOrderId = await this.redisService.get(idempotencyRedisKey);
    if (cachedOrderId) {
      const existing = await this.orderRepo.findOne({
        where: { id: cachedOrderId },
      });
      if (existing) {
        this.logger.log(
          `Idempotency hit (Redis) for key=${dto.idempotencyKey}`,
        );
        return existing;
      }
    }

    const normalizedPhone = validateGhanaianPhone(dto.phoneNumber);
    if (!normalizedPhone) {
      throw new UnprocessableEntityException(
        'Phone number must be a valid Ghanaian number (0XXXXXXXXX or +233XXXXXXXXX)',
      );
    }

    const bundle = await this.catalogService.findByIdForOrder(dto.bundleId);

    let referenceCode: string;
    let attempts = 0;
    do {
      referenceCode = generateTransactionReference();
      attempts++;
      if (attempts > 10) {
        throw new Error(
          'Failed to generate unique reference code after 10 attempts',
        );
      }
    } while (await this.orderRepo.findOne({ where: { referenceCode } }));

    try {
      const order = this.orderRepo.create({
        referenceCode,
        idempotencyKey: dto.idempotencyKey,
        userId,
        bundleId: bundle.id,
        amount: bundle.amount,
        network: bundle.network,
        bundleType: bundle.bundleType,
        phoneNumber: normalizedPhone,
        email: dto.email ?? null,
        status: OrderStatus.PENDING_PAYMENT,
        channel: userId ? OrderChannel.CUSTOMER : OrderChannel.GUEST,
      });

      const savedOrder = await this.orderRepo.save(order);

      await this.redisService.set(
        idempotencyRedisKey,
        savedOrder.id,
        IDEMPOTENCY_CACHE_TTL,
      );

      await this.auditService.log({
        entityType: 'Order',
        entityId: savedOrder.id,
        action: 'ORDER_CREATED',
        actorId: userId ?? undefined,
        actorType: userId ? 'user' : 'system',
        metadata: {
          referenceCode: savedOrder.referenceCode,
          bundleId: bundle.id,
          amount: bundle.amount,
          phoneNumber: normalizedPhone,
        },
      });

      this.logger.log(
        `Order created: orderId=${savedOrder.id} ref=${referenceCode}`,
      );

      if (userId) {
        void this.savedRecipientsService
          .markUsed(userId, normalizedPhone)
          .catch(() => {});
        if (dto.saveRecipient) {
          void this.savedRecipientsService
            .create(userId, {
              phoneNumber: normalizedPhone,
              label: dto.recipientLabel ?? null,
              network: bundle.network,
            })
            .catch(() => {});
        }
      }

      return savedOrder;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('duplicate key') &&
        error.message.includes('idempotency_key')
      ) {
        const existing = await this.orderRepo.findOne({
          where: { idempotencyKey: dto.idempotencyKey },
        });
        if (existing) {
          this.logger.log(`Idempotency hit (DB) for key=${dto.idempotencyKey}`);
          return existing;
        }
      }
      throw error;
    }
  }

  /**
   * Settle an authenticated user's PENDING_PAYMENT order against their wallet
   * — spend prior refund / retry credits. Atomic: wallet debit + order → PAID
   * happens in one transaction.
   */
  async payOrderWithWallet(orderId: string, userId: string): Promise<Order> {
    const paid = await this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id: orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        throw new NotFoundException(`Order ${orderId} not found`);
      }
      if (order.userId !== userId) {
        throw new BadRequestException('You do not own this order');
      }
      if (order.status === OrderStatus.PAID) {
        // Idempotent — already paid via wallet on a prior call.
        return order;
      }
      if (order.status !== OrderStatus.PENDING_PAYMENT) {
        throw new BadRequestException(
          `Order ${order.referenceCode} cannot be paid from wallet — current status: ${order.status}`,
        );
      }

      const amount = parseFloat(order.amount);
      const wallet = await manager.findOne(Wallet, { where: { userId } });
      if (!wallet) {
        throw new BadRequestException('Wallet not found for this user');
      }
      if (parseFloat(wallet.balance) < amount) {
        throw new BadRequestException(
          `Insufficient wallet balance: have ${wallet.balance} GHS, need ${amount.toFixed(2)} GHS`,
        );
      }

      await this.walletService.postLedgerEntryWithManager(manager, {
        walletId: wallet.id,
        direction: LedgerDirection.DEBIT,
        amount,
        category: LedgerCategory.PURCHASE,
        referenceType: 'Order',
        referenceId: order.id,
        idempotencyKey: `wallet-pay:${order.id}`,
        description: `Wallet payment for order ${order.referenceCode}`,
        actorId: userId,
        actorType: 'user',
      });

      order.status = OrderStatus.PAID;
      await manager.save(Order, order);

      const audit = manager.create(AuditLog, {
        entityType: 'Order',
        entityId: order.id,
        action: 'ORDER_PAID_FROM_WALLET',
        actorId: userId,
        actorType: 'user',
        metadata: {
          referenceCode: order.referenceCode,
          amount: order.amount,
          walletId: wallet.id,
        },
      });
      await manager.save(AuditLog, audit);

      return order;
    });

    return paid;
  }

  /**
   * Recent PAID orders for the public homepage ticker. PII-light shape with
   * the phone partially masked.
   */
  async listRecentPublic(limit: number): Promise<
    Array<{
      maskedPhone: string;
      network: string;
      bundleSize: string | null;
      createdAt: Date;
    }>
  > {
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400 * 1000);
    const rows = await this.orderRepo
      .createQueryBuilder('o')
      .leftJoin('bundles', 'b', 'b.id = o.bundle_id')
      .select([
        'o.phoneNumber AS "phoneNumber"',
        'o.network AS network',
        'o.createdAt AS "createdAt"',
        'b.data_volume AS "bundleSize"',
      ])
      .where('o.status = :status', { status: OrderStatus.PAID })
      .andWhere('o.created_at >= :since', { since: sevenDaysAgo })
      .orderBy('o.created_at', 'DESC')
      .limit(limit)
      .getRawMany<{
        phoneNumber: string;
        network: string;
        createdAt: Date;
        bundleSize: string | null;
      }>();

    return rows.map((r) => ({
      maskedPhone: maskGhPhone(r.phoneNumber),
      network: r.network,
      bundleSize: r.bundleSize,
      createdAt: r.createdAt,
    }));
  }

  async findByReferenceCode(referenceCode: string): Promise<Order> {
    const order = await this.orderRepo.findOne({
      where: { referenceCode },
      select: [
        'id',
        'referenceCode',
        'status',
        'amount',
        'network',
        'bundleType',
        'phoneNumber',
        'createdAt',
        'updatedAt',
      ],
    });

    if (!order) {
      throw new NotFoundException(`Order ${referenceCode} not found`);
    }

    return order;
  }

  async findUserOrderById(userId: string, id: string): Promise<Order> {
    const order = await this.orderRepo.findOne({ where: { id, userId } });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return order;
  }

  async updateUserOrder(
    userId: string,
    id: string,
    dto: UpdateOrderDto,
  ): Promise<Order> {
    const order = await this.findUserOrderById(userId, id);

    if (order.status !== OrderStatus.PENDING_PAYMENT) {
      throw new ConflictException('Only pending payment orders can be updated');
    }

    if (dto.phoneNumber !== undefined) {
      const normalizedPhone = validateGhanaianPhone(dto.phoneNumber);
      if (!normalizedPhone) {
        throw new UnprocessableEntityException(
          'Phone number must be a valid Ghanaian number (0XXXXXXXXX or +233XXXXXXXXX)',
        );
      }
      order.phoneNumber = normalizedPhone;
    }

    if (dto.email !== undefined) {
      order.email = dto.email;
    }

    return this.orderRepo.save(order);
  }

  async softDeleteUserOrder(userId: string, id: string): Promise<void> {
    const order = await this.findUserOrderById(userId, id);

    if (order.status !== OrderStatus.PENDING_PAYMENT) {
      throw new ConflictException('Only pending payment orders can be deleted');
    }

    await this.orderRepo.softDelete(id);

    await this.auditService.log({
      entityType: 'Order',
      entityId: id,
      action: 'ORDER_SOFT_DELETED',
      actorId: userId,
      actorType: 'user',
      metadata: { referenceCode: order.referenceCode },
    });
  }

  async findUserOrders(
    userId: string,
    query: OrderQueryDto,
  ): Promise<PaginatedResponseDto<Order>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .select([
        'order.id',
        'order.referenceCode',
        'order.status',
        'order.amount',
        'order.network',
        'order.bundleType',
        'order.phoneNumber',
        'order.createdAt',
        'order.updatedAt',
      ])
      .where('order.userId = :userId', { userId })
      .andWhere('order.deletedAt IS NULL')
      .orderBy('order.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.status) {
      qb.andWhere('order.status = :status', { status: query.status });
    }

    if (query.network) {
      qb.andWhere('order.network = :network', { network: query.network });
    }

    if (query.after) {
      qb.andWhere('order.createdAt >= :after', {
        after: new Date(query.after),
      });
    }

    if (query.before) {
      qb.andWhere('order.createdAt <= :before', {
        before: new Date(query.before),
      });
    }

    const [orders, total] = await qb.getManyAndCount();
    const meta = new PaginationMetaDto(page, limit, total);

    return new PaginatedResponseDto(orders, meta);
  }

  async findById(id: string): Promise<Order | null> {
    return this.orderRepo.findOne({ where: { id } });
  }

  /**
   * Bulk-expires stale pending_payment orders older than 30 minutes.
   */
  async expireStaleOrders(): Promise<number> {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

    const result = await this.orderRepo
      .createQueryBuilder()
      .update(Order)
      .set({ status: OrderStatus.EXPIRED })
      .where('status = :status', { status: OrderStatus.PENDING_PAYMENT })
      .andWhere('createdAt < :cutoff', { cutoff: thirtyMinutesAgo })
      .execute();

    return result.affected ?? 0;
  }
}
