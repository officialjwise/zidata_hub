import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Wallet } from './entities/wallet.entity';
import {
  LedgerCategory,
  LedgerDirection,
  WalletLedgerEntry,
} from './entities/wallet-ledger.entity';
import { Refund, RefundStatus } from './entities/refund.entity';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { WalletBalanceDto } from './dto/deposit.dto';

/**
 * Inputs to a ledger posting. `amount` must be positive; `direction` carries
 * the sign. `idempotencyKey`, when present, makes the post safely re-runnable.
 */
export interface PostLedgerInput {
  walletId: string;
  direction: LedgerDirection;
  amount: number;
  category: LedgerCategory;
  referenceType?: string | null;
  referenceId?: string | null;
  idempotencyKey?: string | null;
  description?: string | null;
  actorId?: string | null;
  actorType?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @InjectRepository(Wallet)
    private readonly walletRepo: Repository<Wallet>,
    @InjectRepository(WalletLedgerEntry)
    private readonly ledgerRepo: Repository<WalletLedgerEntry>,
    @InjectRepository(Refund)
    private readonly refundRepo: Repository<Refund>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
  ) {}

  // ── Read paths ──────────────────────────────────────────────────────────

  async getBalance(userId: string): Promise<WalletBalanceDto> {
    const wallet = await this.walletRepo.findOne({
      where: { userId },
      select: ['id', 'balance', 'currency'],
    });

    if (!wallet) {
      throw new NotFoundException('Wallet not found for this user');
    }

    return {
      balance: parseFloat(wallet.balance) || 0,
      currency: wallet.currency,
    };
  }

  async listLedgerEntries(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<{
    data: WalletLedgerEntry[];
    meta: { page: number; limit: number; total: number };
  }> {
    const wallet = await this.walletRepo.findOne({
      where: { userId },
      select: ['id'],
    });
    if (!wallet) {
      throw new NotFoundException('Wallet not found for this user');
    }

    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const safePage = Math.max(page, 1);

    const [data, total] = await this.ledgerRepo.findAndCount({
      where: { walletId: wallet.id },
      order: { createdAt: 'DESC' },
      take: safeLimit,
      skip: (safePage - 1) * safeLimit,
    });

    return { data, meta: { page: safePage, limit: safeLimit, total } };
  }

  /**
   * Debit the wallet to pay for an order. Used when the customer chooses
   * "pay from wallet" on a retry checkout.
   *
   * Throws BadRequestException on insufficient balance.
   */
  async debitForPurchase(params: {
    userId: string;
    amount: number;
    orderId: string;
    idempotencyKey: string;
  }): Promise<WalletLedgerEntry> {
    if (params.amount <= 0) {
      throw new BadRequestException('Debit amount must be positive');
    }

    return this.dataSource.transaction(async (manager) => {
      const wallet = await this.lockWallet(manager, params.userId);
      if (parseFloat(wallet.balance) < params.amount) {
        throw new BadRequestException('Insufficient wallet balance');
      }
      return this.postLedgerEntryWithManager(manager, {
        walletId: wallet.id,
        direction: LedgerDirection.DEBIT,
        amount: params.amount,
        category: LedgerCategory.PURCHASE,
        referenceType: 'Order',
        referenceId: params.orderId,
        idempotencyKey: `purchase:${params.idempotencyKey}`,
        description: 'Bundle purchase debit',
        actorId: params.userId,
        actorType: 'user',
      });
    });
  }

  /**
   * Issue a refund credit for a cancelled / refunded order. Posts a CREDIT
   * to the customer's wallet (platform-bound retry credit).
   *
   * Idempotent on orderId — a second call for the same order returns the
   * existing Refund row.
   */
  async issueRefundForOrder(params: {
    orderId: string;
    userId: string;
    amount: number;
    reason: string;
    initiatedBy?: string | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<Refund> {
    if (params.amount <= 0) {
      throw new BadRequestException('Refund amount must be positive');
    }

    const refund = await this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(Refund, {
        where: { orderId: params.orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (existing) {
        this.logger.log(
          `Refund for orderId=${params.orderId} already exists (id=${existing.id}) — idempotent no-op`,
        );
        return existing;
      }

      const wallet = await this.lockWallet(manager, params.userId);

      const ledger = await this.postLedgerEntryWithManager(manager, {
        walletId: wallet.id,
        direction: LedgerDirection.CREDIT,
        amount: params.amount,
        category: LedgerCategory.REFUND,
        referenceType: 'Order',
        referenceId: params.orderId,
        idempotencyKey: `refund:${params.orderId}`,
        description: params.reason,
        actorId: params.initiatedBy ?? null,
        actorType: params.initiatedBy ? 'super_admin' : 'system',
        metadata: params.metadata ?? null,
      });

      const refund = manager.create(Refund, {
        orderId: params.orderId,
        userId: params.userId,
        amount: params.amount.toFixed(2),
        status: RefundStatus.SUCCEEDED,
        reason: params.reason,
        ledgerEntryId: ledger.id,
        initiatedBy: params.initiatedBy ?? null,
        metadata: params.metadata ?? null,
        completedAt: new Date(),
      });
      await manager.save(Refund, refund);

      const auditEntry = manager.create(AuditLog, {
        entityType: 'Refund',
        entityId: refund.id,
        action: 'REFUND_ISSUED',
        actorId: params.initiatedBy ?? null,
        actorType: params.initiatedBy ? 'admin' : 'system',
        metadata: {
          orderId: params.orderId,
          amount: refund.amount,
          ledgerEntryId: ledger.id,
        },
      });
      await manager.save(AuditLog, auditEntry);

      return refund;
    });

    return refund;
  }

  // ── Core ledger primitive ───────────────────────────────────────────────

  /**
   * The ONE path for mutating a wallet balance. Every credit/debit in the
   * platform must call this method. Caller MUST pass an EntityManager that's
   * already inside a transaction; the lock on the wallet row is acquired here.
   */
  async postLedgerEntryWithManager(
    manager: EntityManager,
    input: PostLedgerInput,
  ): Promise<WalletLedgerEntry> {
    if (input.idempotencyKey) {
      const existing = await manager.findOne(WalletLedgerEntry, {
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        return existing;
      }
    }

    const wallet = await manager.findOne(Wallet, {
      where: { id: input.walletId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${input.walletId} not found`);
    }

    const currentBalance = parseFloat(wallet.balance);
    const delta =
      input.direction === LedgerDirection.CREDIT ? input.amount : -input.amount;
    const newBalance = Number((currentBalance + delta).toFixed(2));

    if (newBalance < 0) {
      throw new BadRequestException(
        `Posting would drive wallet ${wallet.id} negative (current=${currentBalance}, delta=${delta})`,
      );
    }

    wallet.balance = newBalance.toFixed(2);
    await manager.save(Wallet, wallet);

    const entry = manager.create(WalletLedgerEntry, {
      walletId: wallet.id,
      direction: input.direction,
      amount: input.amount.toFixed(2),
      balanceAfter: newBalance.toFixed(2),
      category: input.category,
      referenceType: input.referenceType ?? null,
      referenceId: input.referenceId ?? null,
      idempotencyKey: input.idempotencyKey ?? null,
      description: input.description ?? null,
      actorId: input.actorId ?? null,
      actorType: input.actorType ?? null,
      metadata: input.metadata ?? null,
    });
    return manager.save(WalletLedgerEntry, entry);
  }

  private async lockWallet(
    manager: EntityManager,
    userId: string,
  ): Promise<Wallet> {
    const wallet = await manager.findOne(Wallet, {
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!wallet) {
      throw new NotFoundException('Wallet not found for this user');
    }
    return wallet;
  }
}
