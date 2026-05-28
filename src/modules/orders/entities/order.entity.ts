import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { OrderStatus } from '../../../common/constants/order-status.enum';
import { Network } from '../../../common/constants/network.enum';
import { BundleType } from '../../../common/constants/bundle-type.enum';
import { User } from '../../users/entities/user.entity';

// Forward declare to avoid circular imports at entity level
type PaymentRelation = any;

export enum OrderChannel {
  GUEST = 'guest',
  CUSTOMER = 'customer',
}

@Entity('orders')
@Index(['userId', 'createdAt'])
@Index(['status', 'createdAt'])
@Index(['phoneNumber', 'createdAt'])
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * Human-readable reference for customer communication and status polling.
   * Format: TXN-XXXXXXXXXX
   */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 20, name: 'reference_code', unique: true })
  referenceCode: string;

  /**
   * Client-generated UUID v4 for idempotency.
   */
  @Index({ unique: true })
  @Column({
    type: 'varchar',
    length: 36,
    name: 'idempotency_key',
    unique: true,
  })
  idempotencyKey: string;

  /**
   * Nullable: null means the order was placed as a guest.
   */
  @Index()
  @Column({ type: 'uuid', name: 'user_id', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, (user) => user.orders, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ type: 'uuid', name: 'bundle_id' })
  bundleId: string;

  /**
   * Amount denormalized from bundle at order creation time.
   */
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: string;

  @Column({ type: 'enum', enum: Network })
  network: Network;

  @Column({ type: 'enum', enum: BundleType, name: 'bundle_type' })
  bundleType: BundleType;

  @Index()
  @Column({ type: 'varchar', length: 20, name: 'phone_number' })
  phoneNumber: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.PENDING_PAYMENT,
  })
  status: OrderStatus;

  @Column({
    type: 'enum',
    enum: OrderChannel,
    default: OrderChannel.CUSTOMER,
  })
  channel: OrderChannel;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  /**
   * updated_at managed by set_updated_at PostgreSQL trigger.
   */
  @Column({
    type: 'timestamptz',
    name: 'updated_at',
    default: () => 'NOW()',
  })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt: Date | null;

  @OneToOne('Payment', 'order')
  payment: PaymentRelation;
}
