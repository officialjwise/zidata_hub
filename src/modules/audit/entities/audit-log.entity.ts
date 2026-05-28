import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Append-only audit trail for all state-changing actions.
 * This table must NEVER be updated or deleted from.
 * In production, the DB user should have INSERT-only privilege on this table.
 */
@Entity('audit_logs')
@Index(['entityType', 'entityId'])
@Index(['actorId', 'createdAt'])
@Index(['action', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * The type of entity being acted upon (e.g., 'Order', 'Payment', 'User').
   */
  @Column({ type: 'varchar', length: 100, name: 'entity_type' })
  entityType: string;

  /**
   * The UUID of the affected entity.
   */
  @Index()
  @Column({ type: 'uuid', name: 'entity_id' })
  entityId: string;

  /**
   * Machine-readable action identifier (e.g., 'ORDER_PAID', 'FULFILLMENT_SUCCESS').
   */
  @Column({ type: 'varchar', length: 100 })
  action: string;

  /**
   * The user who triggered the action. Null for system-triggered actions
   * (webhooks, cron jobs).
   */
  @Column({ type: 'uuid', name: 'actor_id', nullable: true })
  actorId: string | null;

  /**
   * Actor type: 'user', 'admin', or 'system'.
   */
  @Column({
    type: 'varchar',
    length: 20,
    name: 'actor_type',
    default: 'system',
  })
  actorType: string;

  /**
   * Structured payload with before/after state or relevant context.
   * Stored as JSONB for flexible querying without schema migrations.
   */
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  /**
   * IP address of the request that triggered the action, if applicable.
   */
  @Column({ type: 'varchar', length: 45, name: 'ip_address', nullable: true })
  ipAddress: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
