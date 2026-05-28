import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ulid } from 'ulid';
import { BundleType } from '../../../common/constants/bundle-type.enum';
import { Network } from '../../../common/constants/network.enum';

@Entity('bundles')
@Index(['network', 'isActive', 'sortOrder'])
@Index(['publicId'], { unique: true })
export class Bundle {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /**
   * Stable, URL-safe public identifier for bundles. Used wherever a
   * bundle is exposed to admins / clients. Internal joins continue to
   * use the UUID `id`.
   */
  @Column({ type: 'varchar', length: 64, name: 'public_id', unique: true })
  publicId: string;

  @BeforeInsert()
  private generatePublicId(): void {
    if (!this.publicId) {
      this.publicId = `bdl_${ulid()}`;
    }
  }

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: Network,
  })
  network: Network;

  @Column({
    type: 'enum',
    enum: BundleType,
    name: 'bundle_type',
  })
  bundleType: BundleType;

  /**
   * Retail price in GHS — DECIMAL(10,2). The single price every caller
   * pays (guest and customer). CHECK constraint enforced in migration.
   */
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: string;

  /**
   * Provider-specific bundle code. Optional in this slim build — kept on the
   * entity so admins can record the upstream code if they integrate a
   * supplier later.
   */
  @Column({
    type: 'varchar',
    length: 100,
    name: 'provider_code',
    nullable: true,
  })
  providerCode: string | null;

  /**
   * Data volume in MB format (e.g. "1024MB", "500MB").
   */
  @Column({ type: 'varchar', length: 50, name: 'data_volume', nullable: true })
  dataVolume: string | null;

  /**
   * Validity period in days.
   */
  @Column({ type: 'int', name: 'validity_days', nullable: true })
  validityDays: number | null;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;

  @Column({ type: 'int', default: 0, name: 'sort_order' })
  sortOrder: number;

  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @Column({
    type: 'timestamptz',
    name: 'updated_at',
    default: () => 'NOW()',
  })
  updatedAt: Date;
}
