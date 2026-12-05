import { Column, DeleteDateColumn, Entity, Index, OneToMany, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { UserRole } from '../enums';
import { BoardingHouse } from './boarding-house.entity';
import { Contract } from './contract.entity';
import { Notification } from './notification.entity';

@Entity({ name: 'users' })
@Index('uq_users_email', ['email'], { unique: true })
@Index('uq_users_google_id', ['googleId'], { unique: true })
@Index('uq_users_phone', ['phone'], { unique: true })
@Index('idx_users_role_active', ['role', 'isActive'])
@Index('uq_users_citizen_id_hash', ['citizenIdHash'], { unique: true })
export class User extends AuditableEntity {
  /** 191 chars keeps the unique index within InnoDB limits on utf8mb4. */
  @Column({ name: 'email', type: 'varchar', length: 191 })
  email!: string;

  /** NULL for accounts created only via Google OAuth2. */
  @Column({ name: 'password_hash', type: 'varchar', length: 255, nullable: true, select: false })
  passwordHash!: string | null;

  @Column({ name: 'google_id', type: 'varchar', length: 64, nullable: true })
  googleId!: string | null;

  @Column({ name: 'full_name', type: 'varchar', length: 100 })
  fullName!: string;

  /** Vietnamese mobile number in E.164 format, e.g. +84901234567. */
  @Column({ name: 'phone', type: 'varchar', length: 15, nullable: true })
  phone!: string | null;

  @Column({ name: 'avatar_url', type: 'varchar', length: 500, nullable: true })
  avatarUrl!: string | null;

  /** Citizen ID (CCCD) encrypted at application level (AES-256-GCM). */
  @Column({ name: 'citizen_id_encrypted', type: 'varchar', length: 255, nullable: true, select: false })
  citizenIdEncrypted!: string | null;

  /** HMAC blind index of the CCCD number: enforces one account per CCCD without decrypting. */
  @Column({ name: 'citizen_id_hash', type: 'char', length: 64, nullable: true, select: false })
  citizenIdHash!: string | null;

  /** Private storage keys of the CCCD photos (front/back). Never exposed as public URLs. */
  @Column({ name: 'citizen_id_front_key', type: 'varchar', length: 500, nullable: true, select: false })
  citizenIdFrontKey!: string | null;

  @Column({ name: 'citizen_id_back_key', type: 'varchar', length: 500, nullable: true, select: false })
  citizenIdBackKey!: string | null;

  @Column({ name: 'citizen_id_updated_at', type: 'datetime', nullable: true })
  citizenIdUpdatedAt!: Date | null;

  @Column({ name: 'role', type: 'enum', enum: UserRole, default: UserRole.TENANT })
  role!: UserRole;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'email_verified_at', type: 'datetime', nullable: true })
  emailVerifiedAt!: Date | null;

  @Column({ name: 'landlord_verified_at', type: 'datetime', nullable: true })
  landlordVerifiedAt!: Date | null;

  @Column({ name: 'last_login_at', type: 'datetime', nullable: true })
  lastLoginAt!: Date | null;

  @DeleteDateColumn({ name: 'deleted_at', type: 'datetime', precision: 3, nullable: true })
  deletedAt!: Date | null;

  @OneToMany(() => BoardingHouse, (house) => house.landlord)
  boardingHouses!: Relation<BoardingHouse[]>;

  @OneToMany(() => Contract, (contract) => contract.tenant)
  contracts!: Relation<Contract[]>;

  @OneToMany(() => Notification, (notification) => notification.user)
  notifications!: Relation<Notification[]>;
}
