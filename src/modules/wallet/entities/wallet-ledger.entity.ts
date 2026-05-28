import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Wallet } from './wallet.entity';

/**
 * Direction of a ledger entry relative to the wallet.
 *
 * CREDIT — money/credit moving INTO the wallet (refunds, adjustments).
 * DEBIT  — money/credit moving OUT of the wallet (purchases, adjustments).
 */
export enum LedgerDirection {
  CREDIT = 'credit',
  DEBIT = 'debit',
}

/**
 * Business categorisation of a ledger entry. Slimmed for this build —
 * no agent deposits or commissions exist.
 *
 * - PURCHASE    wallet was used to pay for a bundle order (debit)
 * - REFUND      platform refunded a failed/cancelled order (credit)
 * - ADJUSTMENT  super-admin manual correction (signed; credit or debit)
 */
export enum LedgerCategory {
  PURCHASE = 'purchase',
  REFUND = 'refund',
  ADJUSTMENT = 'adjustment',
}

/**
 * Immutable, append-only ledger of every wallet mutation.
 */
@Entity('wallet_ledger')
@Index(['walletId', 'createdAt'])
@Index(['referenceType', 'referenceId'])
export class WalletLedgerEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'wallet_id' })
  walletId: string;

  @ManyToOne(() => Wallet, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'wallet_id' })
  wallet?: Wallet;

  @Column({ type: 'enum', enum: LedgerDirection })
  direction: LedgerDirection;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: 'Always positive; direction carries the sign',
  })
  amount: string;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    name: 'balance_after',
    comment: 'Wallet balance after this entry was applied',
  })
  balanceAfter: string;

  @Column({ type: 'enum', enum: LedgerCategory })
  category: LedgerCategory;

  @Column({
    type: 'varchar',
    length: 50,
    name: 'reference_type',
    nullable: true,
    comment: "e.g. 'Order', 'Refund'",
  })
  referenceType: string | null;

  @Column({ type: 'uuid', name: 'reference_id', nullable: true })
  referenceId: string | null;

  @Index({ unique: true, where: '"idempotency_key" IS NOT NULL' })
  @Column({
    type: 'varchar',
    length: 80,
    name: 'idempotency_key',
    nullable: true,
    comment: 'When set, must be globally unique — prevents duplicate postings',
  })
  idempotencyKey: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description: string | null;

  @Column({ type: 'uuid', name: 'actor_id', nullable: true })
  actorId: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    name: 'actor_type',
    nullable: true,
    comment: 'user | super_admin | system',
  })
  actorType: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
