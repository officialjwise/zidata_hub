import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { WalletLedgerEntry } from './wallet-ledger.entity';

export enum RefundStatus {
  PENDING = 'pending',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  // Refund was posted but later reversed via super-admin wallet adjustment
  // (e.g. because the supplier had actually delivered the bundle and the
  // refund should never have fired). Treasury excludes these so net profit
  // reflects reality.
  REVERSED = 'reversed',
}

/**
 * Refund record — produced when an order cannot be fulfilled after the
 * customer has paid. The refund posts a CREDIT entry to the customer's
 * wallet (as a retry credit) rather than reversing the Paystack payment;
 * customer wallet credits are platform-bound and reusable for the next attempt.
 *
 * For agents, refunds credit the agent wallet just like a deposit — same
 * ledger semantics, but the credit is real money the agent can re-spend
 * (and, in future, withdraw).
 */
@Entity('refunds')
@Index(['orderId'], { unique: true })
@Index(['status', 'createdAt'])
export class Refund {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'order_id', unique: true })
  orderId: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: string;

  @Column({
    type: 'enum',
    enum: RefundStatus,
    default: RefundStatus.PENDING,
  })
  status: RefundStatus;

  @Column({ type: 'varchar', length: 255 })
  reason: string;

  @Column({ type: 'uuid', name: 'ledger_entry_id', nullable: true })
  ledgerEntryId: string | null;

  @ManyToOne(() => WalletLedgerEntry, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'ledger_entry_id' })
  ledgerEntry?: WalletLedgerEntry | null;

  @Column({ type: 'uuid', name: 'initiated_by', nullable: true })
  initiatedBy: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @Column({ type: 'text', name: 'failure_reason', nullable: true })
  failureReason: string | null;

  @Column({ type: 'timestamptz', name: 'completed_at', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @Column({
    type: 'timestamptz',
    name: 'updated_at',
    nullable: true,
  })
  updatedAt: Date | null;
}
