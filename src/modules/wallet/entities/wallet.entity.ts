import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

/**
 * Standalone wallet — one per customer. Holds refund credit only; no funding
 * path in this build. Every balance mutation MUST go through a wallet_ledger
 * entry via WalletService.postLedgerEntryWithManager.
 */
@Entity('wallets')
@Index(['userId'], { unique: true })
export class Wallet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id', unique: true })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE', eager: false })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    default: 0,
    comment: 'Balance in GHS — only the ledger-posting path may update this.',
  })
  balance: string;

  @Column({
    type: 'varchar',
    length: 3,
    default: 'GHS',
  })
  currency: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  /**
   * updated_at is managed by a PostgreSQL trigger (set_updated_at).
   */
  @Column({
    type: 'timestamptz',
    name: 'updated_at',
    nullable: true,
  })
  updatedAt: Date | null;
}
