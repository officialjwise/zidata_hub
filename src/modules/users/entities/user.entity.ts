import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserRole } from '../../../common/constants/user-role.enum';

// Forward-declare to avoid circular import at entity level

type OrderRelation = any;

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({
    type: 'varchar',
    length: 255,
    name: 'password_hash',
    nullable: true,
    // Never loaded unless an explicit .addSelect('user.passwordHash') is used.
    // Auth code that needs to verify must opt-in explicitly via findOne({
    // select: ['passwordHash', ...] }).
    select: false,
  })
  passwordHash: string | null;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Index()
  @Column({ type: 'varchar', length: 20, name: 'phone_number', nullable: true })
  phoneNumber: string | null;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.CUSTOMER,
  })
  role: UserRole;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;

  @Column({ type: 'boolean', default: false, name: 'email_verified' })
  emailVerified: boolean;

  @Column({
    type: 'boolean',
    default: true,
    name: 'mfa_enabled',
    comment: '2FA (One-Time Password via email) enabled for this user',
  })
  mfaEnabled: boolean;

  @Column({
    type: 'varchar',
    length: 50,
    name: 'oauth_provider',
    nullable: true,
  })
  oauthProvider: string | null;

  @Column({
    type: 'varchar',
    length: 255,
    name: 'oauth_subject',
    nullable: true,
  })
  oauthSubject: string | null;

  @DeleteDateColumn({ type: 'timestamptz', name: 'deleted_at', nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  /**
   * updated_at is managed by a PostgreSQL trigger (set_updated_at).
   * NOT using @UpdateDateColumn to ensure the trigger is the single source of truth.
   */
  @Column({
    type: 'timestamptz',
    name: 'updated_at',
    default: () => 'NOW()',
  })
  updatedAt: Date;

  @OneToMany('Order', 'user')
  orders: OrderRelation[];
}
