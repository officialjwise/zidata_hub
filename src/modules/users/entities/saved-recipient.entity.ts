import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity';
import { Network } from '../../../common/constants/network.enum';

/**
 * A phone number the user has saved for fast re-purchase. Each registered
 * customer (and each agent, for their own end-buyers) can save up to a
 * reasonable number of recipients to skip re-typing the number every time.
 *
 * Indexed on (userId, lastUsedAt) so the most recently-used recipients
 * surface first when the dashboard renders the "recent recipients" list.
 *
 * Soft-delete via deletedAt — keeps history visible to the user if they
 * later restore the contact, and preserves ordering audit if needed.
 */
@Entity('saved_recipients')
@Index(['userId', 'lastUsedAt'])
export class SavedRecipient {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  /** Optional friendly label set by the owner. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  label: string | null;

  @Column({ type: 'varchar', length: 20, name: 'phone_number' })
  phoneNumber: string;

  /**
   * Preferred network for the recipient. Helps default the next order to
   * the right network without the user having to pick again. NULL means
   * we don't yet know — usually inferred from the first successful order.
   */
  @Column({ type: 'enum', enum: Network, nullable: true })
  network: Network | null;

  @Column({ type: 'timestamptz', name: 'last_used_at', nullable: true })
  lastUsedAt: Date | null;

  @Column({ type: 'int', name: 'use_count', default: 0 })
  useCount: number;

  @Column({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @Column({ type: 'timestamptz', name: 'updated_at', nullable: true })
  updatedAt: Date | null;
}
