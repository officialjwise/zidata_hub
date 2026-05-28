import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Order } from '../orders/entities/order.entity';
import { Bundle } from '../catalog/entities/bundle.entity';
import { User } from '../users/entities/user.entity';
import { Refund } from '../wallet/entities/refund.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { Payment } from '../payments/entities/payment.entity';
import { AdminOrderQueryDto } from './dto/admin-order-query.dto';
import { CreateBundleDto } from './dto/create-bundle.dto';
import { UpdateBundleDto } from './dto/update-bundle.dto';
import { DashboardStatsDto } from './dto/dashboard-stats.dto';
import {
  AnalyticsFilterDto,
  AnalyticsResponseDto,
  PerformanceAnalyticsDto,
} from './dto/analytics.dto';
import { AuditLogFilterDto } from './dto/audit-log-filter.dto';
import { AdminUserFilterDto } from './dto/user-management.dto';
import { AdminBundleFilterDto } from './dto/bundle-management.dto';
import { AdminUpdateUserDto } from './dto/update-user.dto';
import { UpdateSystemSettingDto } from './dto/system-settings.dto';
import { PricingMatrixDto } from './dto/pricing.dto';
import { SystemSetting } from './entities/system-setting.entity';
import { AuditService } from '../audit/audit.service';
import { CatalogService } from '../catalog/catalog.service';
import { WalletService } from '../wallet/wallet.service';
import { OrderStatus } from '../../common/constants/order-status.enum';
import { PaymentStatus } from '../../common/constants/payment-status.enum';
import { UserRole } from '../../common/constants/user-role.enum';
import {
  PaginatedResponseDto,
  PaginationMetaDto,
} from '../../common/dto/pagination.dto';
import { validateGhanaianPhone } from '../../common/utils/phone-validator';

const PAYSTACK_FEE_RATE = 0.0195; // 1.95% local cards (Paystack Ghana default)

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Bundle)
    private readonly bundleRepo: Repository<Bundle>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Refund)
    private readonly refundRepo: Repository<Refund>,
    @InjectRepository(SystemSetting)
    private readonly systemSettingRepo: Repository<SystemSetting>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly catalogService: CatalogService,
    private readonly walletService: WalletService,
  ) {}

  async getDashboardStats(): Promise<DashboardStatsDto> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalOrders,
      paidOrders,
      pendingOrders,
      refundedOrders,
      todayOrders,
    ] = await Promise.all([
      this.orderRepo.count(),
      this.orderRepo.count({ where: { status: OrderStatus.PAID } }),
      this.orderRepo.count({ where: { status: OrderStatus.PENDING_PAYMENT } }),
      this.orderRepo.count({ where: { status: OrderStatus.REFUNDED } }),
      this.orderRepo
        .createQueryBuilder('order')
        .where('order.createdAt >= :today', { today })
        .getCount(),
    ]);

    const revenueResult = await this.paymentRepo
      .createQueryBuilder('payment')
      .select('COALESCE(SUM(payment.amount), 0)', 'total')
      .where('payment.status = :status', { status: PaymentStatus.SUCCESS })
      .getRawOne<{ total: string }>();

    const todayRevenueResult = await this.paymentRepo
      .createQueryBuilder('payment')
      .select('COALESCE(SUM(payment.amount), 0)', 'total')
      .where('payment.status = :status', { status: PaymentStatus.SUCCESS })
      .andWhere('payment.createdAt >= :today', { today })
      .getRawOne<{ total: string }>();

    const paidRate = totalOrders > 0 ? (paidOrders / totalOrders) * 100 : 0;

    return {
      totalOrders,
      paidOrders,
      refundedOrders,
      pendingOrders,
      totalRevenue: parseFloat(revenueResult?.total ?? '0').toFixed(2),
      todayRevenue: parseFloat(todayRevenueResult?.total ?? '0').toFixed(2),
      todayOrders,
      paidRate: Math.round(paidRate * 100) / 100,
    };
  }

  async findOrders(
    query: AdminOrderQueryDto,
  ): Promise<PaginatedResponseDto<Order>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.orderRepo
      .createQueryBuilder('order')
      .where('order.deletedAt IS NULL')
      .orderBy('order.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.status) {
      qb.andWhere('order.status = :status', { status: query.status });
    }

    if (query.network) {
      qb.andWhere('order.network = :network', { network: query.network });
    }

    if (query.channel) {
      qb.andWhere('order.channel = :channel', { channel: query.channel });
    }

    if (query.phone) {
      qb.andWhere('order.phoneNumber LIKE :phone', {
        phone: `%${query.phone}%`,
      });
    }

    if (query.reference) {
      qb.andWhere('order.referenceCode LIKE :ref', {
        ref: `%${query.reference.toUpperCase()}%`,
      });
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

  async getOrderDetails(idOrRef: string): Promise<{
    order: Order;
    payment: Payment | null;
    refunds: Refund[];
    audit: AuditLog[];
  }> {
    const order = await this.findOrderByIdOrRef(idOrRef);
    if (!order) {
      throw new NotFoundException(`Order ${idOrRef} not found`);
    }
    const [payment, refunds, audit] = await Promise.all([
      this.paymentRepo.findOne({ where: { orderId: order.id } }),
      this.refundRepo.find({
        where: { orderId: order.id },
        order: { createdAt: 'DESC' },
      }),
      this.dataSource.getRepository(AuditLog).find({
        where: { entityType: 'Order', entityId: order.id },
        order: { createdAt: 'DESC' },
        take: 50,
      }),
    ]);
    return { order, payment, refunds, audit };
  }

  async findOrderByIdOrRef(idOrRef: string): Promise<Order | null> {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrRef,
      );
    return this.orderRepo.findOne({
      where: isUuid ? { id: idOrRef } : { referenceCode: idOrRef },
    });
  }

  /**
   * Manually refund a PAID order. Flips the order to REFUNDED and posts a
   * REFUND credit to the customer wallet via the wallet ledger. Idempotent
   * on the order id (the wallet refund layer dedupes).
   */
  async refundOrder(
    idOrRef: string,
    reason: string,
    adminId: string,
  ): Promise<{ orderId: string; refundId: string; status: OrderStatus }> {
    const order = await this.findOrderByIdOrRef(idOrRef);
    if (!order) {
      throw new NotFoundException(`Order ${idOrRef} not found`);
    }

    if (order.status !== OrderStatus.PAID) {
      throw new BadRequestException(
        `Order ${order.referenceCode} is not in PAID status — cannot refund.`,
      );
    }

    if (!order.userId) {
      throw new BadRequestException(
        `Order ${order.referenceCode} has no associated user; cannot credit wallet.`,
      );
    }

    const refund = await this.walletService.issueRefundForOrder({
      orderId: order.id,
      userId: order.userId,
      amount: parseFloat(order.amount),
      reason,
      initiatedBy: adminId,
      metadata: { referenceCode: order.referenceCode },
    });

    order.status = OrderStatus.REFUNDED;
    await this.orderRepo.save(order);

    await this.auditService.log({
      entityType: 'Order',
      entityId: order.id,
      action: 'ORDER_REFUNDED',
      actorId: adminId,
      actorType: 'admin',
      metadata: { reason, refundId: refund.id },
    });

    return { orderId: order.id, refundId: refund.id, status: order.status };
  }

  async listRefunds(filter: {
    page?: number | string;
    limit?: number | string;
    status?: string;
    createdAfter?: string;
    createdBefore?: string;
  }): Promise<PaginatedResponseDto<Refund>> {
    const page = filter.page ? Number(filter.page) : 1;
    const limit = filter.limit ? Number(filter.limit) : 20;

    const qb = this.refundRepo
      .createQueryBuilder('r')
      .orderBy('r.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (filter.status) {
      qb.andWhere('r.status = :status', { status: filter.status });
    }
    if (filter.createdAfter) {
      qb.andWhere('r.createdAt >= :a', { a: new Date(filter.createdAfter) });
    }
    if (filter.createdBefore) {
      qb.andWhere('r.createdAt <= :b', { b: new Date(filter.createdBefore) });
    }

    const [data, total] = await qb.getManyAndCount();
    const meta = new PaginationMetaDto(page, limit, total);
    return new PaginatedResponseDto(data, meta);
  }

  async findBundles(
    query: AdminBundleFilterDto,
  ): Promise<PaginatedResponseDto<Bundle>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.bundleRepo.createQueryBuilder('bundle');

    if (query.includeDeleted) {
      qb.withDeleted();
    } else {
      qb.where('bundle.deletedAt IS NULL');
    }

    if (query.network) {
      qb.andWhere('bundle.network = :network', { network: query.network });
    }

    if (query.bundleType) {
      qb.andWhere('bundle.bundleType = :bundleType', {
        bundleType: query.bundleType,
      });
    }

    if (query.isActive !== undefined) {
      qb.andWhere('bundle.isActive = :isActive', { isActive: query.isActive });
    }

    if (query.search) {
      qb.andWhere(
        '(bundle.name ILIKE :search OR bundle.providerCode ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    const sortMap: Record<string, string> = {
      amount: 'bundle.amount',
      name: 'bundle.name',
      createdAt: 'bundle.createdAt',
      sortOrder: 'bundle.sortOrder',
      network: 'bundle.network',
    };
    const sortColumn = query.sort
      ? (sortMap[query.sort] ?? 'bundle.createdAt')
      : 'bundle.createdAt';
    const sortOrder = query.order?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    qb.orderBy(sortColumn, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [bundles, total] = await qb.getManyAndCount();
    return new PaginatedResponseDto(
      bundles,
      new PaginationMetaDto(page, limit, total),
    );
  }

  async findBundleById(idOrPublicId: string): Promise<Bundle> {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrPublicId,
      );
    const bundle = await this.bundleRepo.findOne({
      where: isUuid ? { id: idOrPublicId } : { publicId: idOrPublicId },
      withDeleted: true,
    });
    if (!bundle) {
      throw new NotFoundException(`Bundle ${idOrPublicId} not found`);
    }
    return bundle;
  }

  async softDeleteBundle(idOrPublicId: string, adminId: string): Promise<void> {
    const bundle = await this.findBundleById(idOrPublicId);

    await this.bundleRepo.update(bundle.id, { isActive: false });
    await this.bundleRepo.softDelete(bundle.id);
    await this.catalogService.invalidateCache();

    await this.auditService.log({
      entityType: 'Bundle',
      entityId: bundle.id,
      action: 'BUNDLE_SOFT_DELETED',
      actorId: adminId,
      actorType: 'admin',
      metadata: { name: bundle.name },
    });
  }

  async restoreBundle(idOrPublicId: string, adminId: string): Promise<Bundle> {
    const bundle = await this.findBundleById(idOrPublicId);
    await this.bundleRepo.restore(bundle.id);
    bundle.isActive = true;
    const restored = await this.bundleRepo.save(bundle);
    await this.catalogService.invalidateCache();

    await this.auditService.log({
      entityType: 'Bundle',
      entityId: bundle.id,
      action: 'BUNDLE_RESTORED',
      actorId: adminId,
      actorType: 'admin',
    });

    return restored;
  }

  async createBundle(dto: CreateBundleDto, adminId: string): Promise<Bundle> {
    const bundle = this.bundleRepo.create({
      name: dto.name,
      description: dto.description ?? null,
      network: dto.network,
      bundleType: dto.bundleType,
      amount: dto.amount.toFixed(2),
      providerCode: dto.providerCode ?? null,
      dataVolume: dto.dataVolume ?? null,
      validityDays: dto.validityDays ?? null,
      sortOrder: dto.sortOrder ?? 0,
      isActive: true,
    });

    const saved = await this.bundleRepo.save(bundle);

    await this.catalogService.invalidateCache();

    await this.auditService.log({
      entityType: 'Bundle',
      entityId: saved.id,
      action: 'BUNDLE_CREATED',
      actorId: adminId,
      actorType: 'admin',
      metadata: { name: dto.name, network: dto.network, amount: dto.amount },
    });

    return saved;
  }

  async updateBundle(
    idOrPublicId: string,
    dto: UpdateBundleDto,
    adminId: string,
  ): Promise<Bundle> {
    const bundle = await this.findBundleById(idOrPublicId);

    const before = { ...bundle };

    if (dto.name !== undefined) bundle.name = dto.name;
    if (dto.description !== undefined) bundle.description = dto.description;
    if (dto.amount !== undefined) bundle.amount = dto.amount.toFixed(2);
    if (dto.providerCode !== undefined) bundle.providerCode = dto.providerCode;
    if (dto.dataVolume !== undefined) bundle.dataVolume = dto.dataVolume;
    if (dto.validityDays !== undefined) bundle.validityDays = dto.validityDays;
    if (dto.isActive !== undefined) bundle.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) bundle.sortOrder = dto.sortOrder;

    const updated = await this.bundleRepo.save(bundle);

    await this.catalogService.invalidateCache();

    await this.auditService.log({
      entityType: 'Bundle',
      entityId: bundle.id,
      action: 'BUNDLE_UPDATED',
      actorId: adminId,
      actorType: 'admin',
      metadata: { before, after: dto },
    });

    return updated;
  }

  async findUsers(
    filter: AdminUserFilterDto,
  ): Promise<PaginatedResponseDto<User>> {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;

    const qb = this.userRepo
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.email',
        'user.name',
        'user.phoneNumber',
        'user.role',
        'user.isActive',
        'user.mfaEnabled',
        'user.createdAt',
      ])
      .where('user.deletedAt IS NULL');

    if (filter.email) {
      qb.andWhere('user.email ILIKE :email', { email: `%${filter.email}%` });
    }

    if (filter.status) {
      qb.andWhere('user.isActive = :isActive', {
        isActive: filter.status === 'active',
      });
    }

    if (filter.role) {
      qb.andWhere('user.role = :role', { role: filter.role });
    }

    if (filter.createdAfter) {
      qb.andWhere('user.createdAt >= :createdAfter', {
        createdAfter: new Date(filter.createdAfter),
      });
    }

    if (filter.createdBefore) {
      qb.andWhere('user.createdAt <= :createdBefore', {
        createdBefore: new Date(filter.createdBefore),
      });
    }

    const sortMap: Record<string, string> = {
      createdAt: 'user.createdAt',
      email: 'user.email',
      name: 'user.name',
    };
    const sortColumn = filter.sort
      ? (sortMap[filter.sort] ?? 'user.createdAt')
      : 'user.createdAt';
    const sortOrder = filter.order?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    qb.orderBy(sortColumn, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [users, total] = await qb.getManyAndCount();
    return new PaginatedResponseDto(
      users,
      new PaginationMetaDto(page, limit, total),
    );
  }

  async findUserById(id: string): Promise<any> {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.email',
        'user.name',
        'user.phoneNumber',
        'user.role',
        'user.isActive',
        'user.mfaEnabled',
        'user.createdAt',
        'user.updatedAt',
      ])
      .where('user.id = :id', { id })
      .getOne();

    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }

    const orderStats = await this.orderRepo
      .createQueryBuilder('order')
      .select('COUNT(*)', 'totalOrders')
      .addSelect(
        `COUNT(CASE WHEN order.status = :paid THEN 1 END)`,
        'paidOrders',
      )
      .addSelect(
        `COUNT(CASE WHEN order.status = :refunded THEN 1 END)`,
        'refundedOrders',
      )
      .addSelect('COALESCE(SUM(order.amount), 0)', 'totalSpent')
      .addSelect('MAX(order.createdAt)', 'lastOrderDate')
      .where('order.userId = :userId', { userId: id })
      .andWhere('order.deletedAt IS NULL')
      .setParameters({
        paid: OrderStatus.PAID,
        refunded: OrderStatus.REFUNDED,
      })
      .getRawOne<{
        totalOrders: string;
        paidOrders: string;
        refundedOrders: string;
        totalSpent: string;
        lastOrderDate: Date | null;
      }>();

    const maskedPhone = user.phoneNumber
      ? this.maskPhoneNumber(user.phoneNumber)
      : null;

    return {
      ...user,
      phoneNumber: maskedPhone,
      totalOrders: parseInt(orderStats?.totalOrders ?? '0', 10),
      paidOrders: parseInt(orderStats?.paidOrders ?? '0', 10),
      refundedOrders: parseInt(orderStats?.refundedOrders ?? '0', 10),
      totalSpent: orderStats?.totalSpent
        ? parseFloat(orderStats.totalSpent).toFixed(2)
        : null,
      lastOrderDate: orderStats?.lastOrderDate ?? null,
    };
  }

  async updateUserStatus(
    userId: string,
    status: string,
    adminId: string,
  ): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const isActive = status === 'active';
    const before = { isActive: user.isActive };

    user.isActive = isActive;
    const updated = await this.userRepo.save(user);

    await this.auditService.log({
      entityType: 'User',
      entityId: userId,
      action: isActive ? 'USER_ENABLED' : 'USER_DISABLED',
      actorId: adminId,
      actorType: 'admin',
      metadata: { before, after: { isActive } },
    });

    return updated;
  }

  async updateUserRole(
    userId: string,
    role: UserRole,
    adminId: string,
  ): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    if (!Object.values(UserRole).includes(role)) {
      throw new BadRequestException(`Invalid role: ${role}`);
    }

    const before = { role: user.role };
    user.role = role;
    const updated = await this.userRepo.save(user);

    await this.auditService.log({
      entityType: 'User',
      entityId: userId,
      action: 'USER_ROLE_CHANGED',
      actorId: adminId,
      actorType: 'admin',
      metadata: { before, after: { role } },
    });

    return updated;
  }

  async updateUser(
    userId: string,
    dto: AdminUpdateUserDto,
    adminId: string,
  ): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const before = {
      email: user.email,
      name: user.name,
      phoneNumber: user.phoneNumber,
    };

    if (dto.email !== undefined) {
      user.email = dto.email.toLowerCase();
    }

    if (dto.name !== undefined) {
      user.name = dto.name;
    }

    if (dto.phoneNumber !== undefined) {
      const normalizedPhone = validateGhanaianPhone(dto.phoneNumber);
      if (!normalizedPhone) {
        throw new BadRequestException('Invalid Ghanaian phone number format');
      }
      user.phoneNumber = normalizedPhone;
    }

    const updated = await this.userRepo.save(user);

    await this.auditService.log({
      entityType: 'User',
      entityId: userId,
      action: 'USER_UPDATED_BY_ADMIN',
      actorId: adminId,
      actorType: 'admin',
      metadata: { before, after: dto },
    });

    return updated;
  }

  async softDeleteUser(userId: string, adminId: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    await this.userRepo.update(userId, { isActive: false });
    await this.userRepo.softDelete(userId);

    await this.auditService.log({
      entityType: 'User',
      entityId: userId,
      action: 'USER_SOFT_DELETED',
      actorId: adminId,
      actorType: 'admin',
      metadata: { email: user.email },
    });
  }

  async getUserOrders(
    userId: string,
    page: number = 1,
    limit: number = 20,
  ): Promise<any> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    const [orders, total] = await this.orderRepo
      .createQueryBuilder('order')
      .select([
        'order.id',
        'order.referenceCode',
        'order.amount',
        'order.network',
        'order.bundleType',
        'order.status',
        'order.createdAt',
      ])
      .where('order.userId = :userId', { userId })
      .andWhere('order.deletedAt IS NULL')
      .orderBy('order.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const meta = new PaginationMetaDto(page, limit, total);
    return new PaginatedResponseDto(orders, meta);
  }

  // ── Analytics ─────────────────────────────────────────────────────────────

  async getDailyAnalytics(
    filter: AnalyticsFilterDto,
  ): Promise<AnalyticsResponseDto> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return this.getAnalyticsForPeriod(today, tomorrow, filter);
  }

  async getWeeklyAnalytics(
    filter: AnalyticsFilterDto,
  ): Promise<AnalyticsResponseDto> {
    const endDate = new Date();
    endDate.setHours(23, 59, 59, 999);
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - 7);
    startDate.setHours(0, 0, 0, 0);
    return this.getAnalyticsForPeriod(startDate, endDate, filter);
  }

  async getMonthlyAnalytics(
    filter: AnalyticsFilterDto,
  ): Promise<AnalyticsResponseDto> {
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date();
    endDate.setHours(23, 59, 59, 999);
    return this.getAnalyticsForPeriod(startDate, endDate, filter, true);
  }

  async getCumulativeAnalytics(): Promise<AnalyticsResponseDto> {
    const startDate = new Date('2000-01-01');
    const endDate = new Date();
    endDate.setHours(23, 59, 59, 999);
    return this.getAnalyticsForPeriod(startDate, endDate, {}, true);
  }

  async getRevenueAnalytics(
    filter: AnalyticsFilterDto,
  ): Promise<AnalyticsResponseDto> {
    const startDate = filter.startDate
      ? new Date(filter.startDate)
      : this.getMonthStart();
    const endDate = filter.endDate ? new Date(filter.endDate) : new Date();
    return this.getAnalyticsForPeriod(startDate, endDate, filter, true);
  }

  async getPerformanceAnalytics(): Promise<PerformanceAnalyticsDto> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const paymentStats = await this.paymentRepo
      .createQueryBuilder('payment')
      .select('COUNT(*)', 'totalAttempts')
      .addSelect(
        `COUNT(CASE WHEN payment.status = :success THEN 1 END)`,
        'successCount',
      )
      .addSelect(
        `COUNT(CASE WHEN payment.status != :success THEN 1 END)`,
        'failureCount',
      )
      .where('payment.createdAt >= :date', { date: thirtyDaysAgo })
      .setParameter('success', PaymentStatus.SUCCESS)
      .getRawOne<{
        totalAttempts: string;
        successCount: string;
        failureCount: string;
      }>();

    const paymentAttempts = parseInt(paymentStats?.totalAttempts ?? '0', 10);
    const paymentSuccesses = parseInt(paymentStats?.successCount ?? '0', 10);
    const paymentFailures = parseInt(paymentStats?.failureCount ?? '0', 10);
    const paymentSuccessRate =
      paymentAttempts > 0 ? (paymentSuccesses / paymentAttempts) * 100 : 0;

    const processingTimeResult = await this.orderRepo
      .createQueryBuilder('order')
      .select(
        'AVG(EXTRACT(EPOCH FROM (order.updatedAt - order.createdAt)) / 60)',
        'avgMinutes',
      )
      .where('order.createdAt >= :date', { date: thirtyDaysAgo })
      .andWhere('order.deletedAt IS NULL')
      .andWhere('order.status = :status', { status: OrderStatus.PAID })
      .getRawOne<{ avgMinutes: string }>();

    const avgProcessingTime = parseFloat(
      processingTimeResult?.avgMinutes ?? '0',
    );

    const periodStart = thirtyDaysAgo.toISOString();
    const periodEnd = new Date().toISOString();

    return {
      paymentSuccessRate: Math.round(paymentSuccessRate * 100) / 100,
      paymentAttempts,
      paymentSuccesses,
      paymentFailures,
      averageOrderToPaidMinutes: Math.round(avgProcessingTime * 100) / 100,
      periodStart,
      periodEnd,
    };
  }

  async getAuditLogs(filter: AuditLogFilterDto): Promise<any> {
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;

    const qb = this.dataSource
      .getRepository(AuditLog)
      .createQueryBuilder('log');

    if (filter.entityType) {
      qb.andWhere('log.entityType = :entityType', {
        entityType: filter.entityType,
      });
    }

    if (filter.entityId) {
      qb.andWhere('log.entityId = :entityId', { entityId: filter.entityId });
    }

    if (filter.action) {
      qb.andWhere('log.action = :action', { action: filter.action });
    }

    if (filter.userId) {
      qb.andWhere('log.actorId = :userId', { userId: filter.userId });
    }

    if (filter.startDate) {
      qb.andWhere('log.createdAt >= :startDate', {
        startDate: new Date(filter.startDate),
      });
    }

    if (filter.endDate) {
      qb.andWhere('log.createdAt <= :endDate', {
        endDate: new Date(filter.endDate),
      });
    }

    const [logs, total] = await qb
      .orderBy('log.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const meta = new PaginationMetaDto(page, limit, total);
    return new PaginatedResponseDto(logs, meta);
  }

  async listSystemSettings(): Promise<SystemSetting[]> {
    return this.systemSettingRepo.find({ order: { key: 'ASC' } });
  }

  async getSystemSettingByKey(key: string): Promise<SystemSetting> {
    const setting = await this.systemSettingRepo.findOne({ where: { key } });
    if (!setting) {
      throw new NotFoundException(`System setting ${key} not found`);
    }
    return setting;
  }

  async upsertSystemSetting(
    key: string,
    dto: UpdateSystemSettingDto,
    adminId: string,
  ): Promise<SystemSetting> {
    const existing = await this.systemSettingRepo.findOne({ where: { key } });
    const before = existing
      ? { value: existing.value, isPublic: existing.isPublic }
      : null;

    const setting = existing
      ? Object.assign(existing, {
          value: dto.value,
          description: dto.description ?? existing.description,
          isPublic: dto.isPublic ?? existing.isPublic,
        })
      : this.systemSettingRepo.create({
          key,
          value: dto.value,
          description: dto.description ?? null,
          isPublic: dto.isPublic ?? false,
        });

    const saved = await this.systemSettingRepo.save(setting);

    await this.auditService.log({
      entityType: 'SystemSetting',
      entityId: saved.id,
      action: existing ? 'SYSTEM_SETTING_UPDATED' : 'SYSTEM_SETTING_CREATED',
      actorId: adminId,
      actorType: 'admin',
      metadata: {
        key,
        before,
        after: { value: saved.value, isPublic: saved.isPublic },
      },
    });

    return saved;
  }

  // ── Pricing matrix ────────────────────────────────────────────────────────

  async getPricingMatrix(): Promise<PricingMatrixDto> {
    const settings = await this.systemSettingRepo.find({
      where: [
        { key: 'pricing.retail_unit_per_gb.MTN' },
        { key: 'pricing.retail_unit_per_gb.TELECEL' },
        { key: 'pricing.retail_unit_per_gb.AIRTELTIGO' },
      ],
    });
    const byKey = new Map(settings.map((s) => [s.key, s.value]));
    const read = (network: string): number =>
      parseFloat(byKey.get(`pricing.retail_unit_per_gb.${network}`) ?? '0');

    return {
      MTN: { retail: read('MTN') },
      TELECEL: { retail: read('TELECEL') },
      AIRTELTIGO: { retail: read('AIRTELTIGO') },
    };
  }

  async updatePricingMatrix(
    body: PricingMatrixDto,
    adminId: string,
  ): Promise<PricingMatrixDto> {
    for (const network of ['MTN', 'TELECEL', 'AIRTELTIGO'] as const) {
      await this.upsertSystemSetting(
        `pricing.retail_unit_per_gb.${network}`,
        { value: body[network].retail.toFixed(2) },
        adminId,
      );
    }
    return body;
  }

  // ── Treasury ──────────────────────────────────────────────────────────────

  async getTreasurySummary(): Promise<{
    grossRevenue: string;
    paystackFees: string;
    refunds: string;
    net: string;
    paidOrders: number;
  }> {
    const paidAgg = await this.paymentRepo
      .createQueryBuilder('payment')
      .select('COALESCE(SUM(payment.amount), 0)', 'total')
      .addSelect('COUNT(*)', 'count')
      .where('payment.status = :status', { status: PaymentStatus.SUCCESS })
      .getRawOne<{ total: string; count: string }>();

    const refundsAgg = await this.refundRepo
      .createQueryBuilder('r')
      .select('COALESCE(SUM(r.amount), 0)', 'total')
      .where('r.status = :status', { status: 'succeeded' })
      .getRawOne<{ total: string }>();

    const gross = parseFloat(paidAgg?.total ?? '0');
    const refunded = parseFloat(refundsAgg?.total ?? '0');
    const fees = gross * PAYSTACK_FEE_RATE;
    const net = gross - refunded - fees;

    return {
      grossRevenue: gross.toFixed(2),
      paystackFees: fees.toFixed(2),
      refunds: refunded.toFixed(2),
      net: net.toFixed(2),
      paidOrders: parseInt(paidAgg?.count ?? '0', 10),
    };
  }

  // ── Channel + timeseries ─────────────────────────────────────────────────

  async getOrdersByChannel(): Promise<{
    guest: { orders: number; revenue: string };
    customer: { orders: number; revenue: string };
    activeCustomers24h: number;
  }> {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const rows = await this.orderRepo
      .createQueryBuilder('o')
      .select(
        `CASE
           WHEN o.user_id IS NULL THEN 'guest'
           ELSE 'customer'
         END`,
        'channel',
      )
      .addSelect('COUNT(*)', 'orders')
      .addSelect('COALESCE(SUM(o.amount), 0)', 'revenue')
      .where('o.deletedAt IS NULL')
      .andWhere('o.status = :status', { status: OrderStatus.PAID })
      .groupBy('channel')
      .getRawMany<{ channel: string; orders: string; revenue: string }>();

    const byChannel = new Map(rows.map((r) => [r.channel, r]));
    const zero = { orders: '0', revenue: '0' };

    const activeCustomers24h = await this.orderRepo
      .createQueryBuilder('o')
      .select('COUNT(DISTINCT o.user_id)', 'c')
      .where('o.user_id IS NOT NULL')
      .andWhere('o.created_at >= :since', { since: dayAgo })
      .getRawOne<{ c: string }>()
      .then((r) => parseInt(r?.c ?? '0', 10));

    return {
      guest: {
        orders: parseInt((byChannel.get('guest') ?? zero).orders, 10),
        revenue: parseFloat((byChannel.get('guest') ?? zero).revenue).toFixed(
          2,
        ),
      },
      customer: {
        orders: parseInt((byChannel.get('customer') ?? zero).orders, 10),
        revenue: parseFloat(
          (byChannel.get('customer') ?? zero).revenue,
        ).toFixed(2),
      },
      activeCustomers24h,
    };
  }

  async getTimeseries(
    days = 30,
  ): Promise<
    Array<{ date: string; orders: number; revenue: string; dataMb: number }>
  > {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (days - 1));

    const rows = await this.orderRepo
      .createQueryBuilder('o')
      .select("DATE_TRUNC('day', o.created_at AT TIME ZONE 'UTC')", 'day')
      .addSelect('COUNT(*)', 'orders')
      .addSelect('COALESCE(SUM(o.amount), 0)', 'revenue')
      .addSelect(
        `COALESCE(SUM(CAST(NULLIF(REGEXP_REPLACE(b.data_volume, '[^0-9]', '', 'g'), '') AS INTEGER)), 0)`,
        'dataMb',
      )
      .leftJoin('bundles', 'b', 'b.id = o.bundle_id')
      .where('o.deletedAt IS NULL')
      .andWhere('o.created_at >= :since', { since })
      .andWhere('o.status = :status', { status: OrderStatus.PAID })
      .groupBy('day')
      .orderBy('day', 'ASC')
      .getRawMany<{
        day: string;
        orders: string;
        revenue: string;
        dataMb: string;
      }>();

    const byDay = new Map(
      rows.map((r) => [
        new Date(r.day).toISOString().slice(0, 10),
        {
          orders: parseInt(r.orders, 10),
          revenue: parseFloat(r.revenue).toFixed(2),
          dataMb: parseInt(r.dataMb, 10),
        },
      ]),
    );

    const series: Array<{
      date: string;
      orders: number;
      revenue: string;
      dataMb: number;
    }> = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(since);
      d.setUTCDate(since.getUTCDate() + i);
      const key = d.toISOString().slice(0, 10);
      const row = byDay.get(key) ?? { orders: 0, revenue: '0.00', dataMb: 0 };
      series.push({ date: key, ...row });
    }
    return series;
  }

  private async getAnalyticsForPeriod(
    startDate: Date,
    endDate: Date,
    filter: AnalyticsFilterDto,
    breakdown: boolean = false,
  ): Promise<AnalyticsResponseDto> {
    let orderQb = this.orderRepo
      .createQueryBuilder('order')
      .where('order.createdAt >= :startDate', { startDate })
      .andWhere('order.createdAt <= :endDate', { endDate })
      .andWhere('order.deletedAt IS NULL');

    if (filter.network) {
      orderQb = orderQb.andWhere('order.network = :network', {
        network: filter.network,
      });
    }

    if (filter.bundle) {
      orderQb = orderQb.andWhere('order.bundleType = :bundle', {
        bundle: filter.bundle,
      });
    }

    const [orders, totalOrders] = await orderQb.getManyAndCount();

    const paidOrders = orders.filter(
      (o) => o.status === OrderStatus.PAID,
    ).length;
    const refundedOrders = orders.filter(
      (o) => o.status === OrderStatus.REFUNDED,
    ).length;
    const pendingOrders = orders.filter(
      (o) => o.status === OrderStatus.PENDING_PAYMENT,
    ).length;

    const totalRevenue = orders
      .filter((o) => o.status === OrderStatus.PAID)
      .reduce((sum, o) => sum + parseFloat(o.amount), 0);
    const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    const successRate = totalOrders > 0 ? (paidOrders / totalOrders) * 100 : 0;
    const refundRate =
      totalOrders > 0 ? (refundedOrders / totalOrders) * 100 : 0;
    const pendingRate =
      totalOrders > 0 ? (pendingOrders / totalOrders) * 100 : 0;

    const topBundles = await this.getTopBundles(orders);

    const byNetwork = breakdown
      ? await this.getNetworkBreakdown(startDate, endDate, filter)
      : [];
    const byBundleType = breakdown
      ? await this.getBundleTypeBreakdown(startDate, endDate, filter)
      : [];

    return {
      metrics: {
        totalOrders,
        paidOrders,
        refundedOrders,
        pendingOrders,
        totalRevenue: totalRevenue.toFixed(2),
        averageOrderValue: averageOrderValue.toFixed(2),
        successRate: Math.round(successRate * 100) / 100,
        refundRate: Math.round(refundRate * 100) / 100,
        pendingRate: Math.round(pendingRate * 100) / 100,
      },
      topBundles,
      byNetwork,
      byBundleType,
      periodStart: startDate.toISOString(),
      periodEnd: endDate.toISOString(),
    };
  }

  private async getTopBundles(orders: Order[]): Promise<any[]> {
    const bundleMap = new Map<
      string,
      { count: number; revenue: number; name: string; network: string }
    >();

    for (const order of orders) {
      if (!bundleMap.has(order.bundleId)) {
        const bundle = await this.bundleRepo.findOne({
          where: { id: order.bundleId },
        });
        bundleMap.set(order.bundleId, {
          count: 0,
          revenue: 0,
          name: bundle?.name ?? 'Unknown',
          network: order.network,
        });
      }

      const item = bundleMap.get(order.bundleId)!;
      item.count += 1;
      item.revenue += parseFloat(order.amount);
    }

    return Array.from(bundleMap.entries())
      .map(([bundleId, data]) => ({
        bundleId,
        bundleName: data.name,
        network: data.network,
        orders: data.count,
        revenue: data.revenue.toFixed(2),
      }))
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 5);
  }

  private async getNetworkBreakdown(
    startDate: Date,
    endDate: Date,
    filter: AnalyticsFilterDto,
  ): Promise<any[]> {
    let qb = this.orderRepo
      .createQueryBuilder('order')
      .select('order.network', 'network')
      .addSelect('COUNT(*)', 'orders')
      .addSelect('COALESCE(SUM(order.amount), 0)', 'revenue')
      .where('order.createdAt >= :startDate', { startDate })
      .andWhere('order.createdAt <= :endDate', { endDate })
      .andWhere('order.deletedAt IS NULL')
      .groupBy('order.network');

    if (filter.bundle) {
      qb = qb.andWhere('order.bundleType = :bundle', { bundle: filter.bundle });
    }

    const results = await qb.getRawMany<{
      network: string;
      orders: string;
      revenue: string;
    }>();

    return results.map((r) => {
      const orders = parseInt(r.orders, 10);
      const revenue = parseFloat(r.revenue);
      return {
        network: r.network,
        revenue: revenue.toFixed(2),
        orders,
        averageOrderValue: orders > 0 ? (revenue / orders).toFixed(2) : '0.00',
      };
    });
  }

  private async getBundleTypeBreakdown(
    startDate: Date,
    endDate: Date,
    filter: AnalyticsFilterDto,
  ): Promise<any[]> {
    let qb = this.orderRepo
      .createQueryBuilder('order')
      .select('order.bundleType', 'bundleType')
      .addSelect('COUNT(*)', 'orders')
      .addSelect('COALESCE(SUM(order.amount), 0)', 'revenue')
      .where('order.createdAt >= :startDate', { startDate })
      .andWhere('order.createdAt <= :endDate', { endDate })
      .andWhere('order.deletedAt IS NULL')
      .groupBy('order.bundleType');

    if (filter.network) {
      qb = qb.andWhere('order.network = :network', { network: filter.network });
    }

    const results = await qb.getRawMany<{
      bundleType: string;
      orders: string;
      revenue: string;
    }>();

    return results.map((r) => {
      const orders = parseInt(r.orders, 10);
      const revenue = parseFloat(r.revenue);
      return {
        bundleType: r.bundleType,
        revenue: revenue.toFixed(2),
        orders,
        averageOrderValue: orders > 0 ? (revenue / orders).toFixed(2) : '0.00',
      };
    });
  }

  private getMonthStart(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }

  private maskPhoneNumber(phone: string): string {
    if (!phone || phone.length < 8) return phone;
    const prefix = phone.slice(0, 4);
    const suffix = phone.slice(-4);
    return `${prefix}****${suffix}`;
  }
}
