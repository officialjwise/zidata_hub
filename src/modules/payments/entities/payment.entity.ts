import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PaymentStatus } from '../../../common/constants/payment-status.enum';
import { Order } from '../../orders/entities/order.entity';

@Entity('payments')
@Index(['status', 'createdAt'])
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * One-to-one with orders. ON DELETE RESTRICT — cannot delete an order
   * if a payment record references it.
   */
  @Index({ unique: true })
  @Column({ type: 'uuid', name: 'order_id', unique: true })
  orderId: string;

  @OneToOne(() => Order, (order) => order.payment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  /**
   * Paystack-assigned transaction reference.
   * Used as deduplication key in webhook processing.
   */
  @Index({ unique: true })
  @Column({
    type: 'varchar',
    length: 100,
    name: 'paystack_reference',
    unique: true,
  })
  paystackReference: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: string;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status: PaymentStatus;

  /**
   * Full Paystack verification response stored as JSONB for audit purposes.
   * Allows replaying or auditing any payment event without calling Paystack again.
   */
  @Column({ type: 'jsonb', name: 'raw_response', nullable: true })
  rawResponse: Record<string, unknown> | null;

  @Column({ type: 'timestamptz', name: 'paid_at', nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @Column({
    type: 'timestamptz',
    name: 'updated_at',
    default: () => 'NOW()',
  })
  updatedAt: Date;
}
