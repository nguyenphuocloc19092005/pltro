import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  type Relation,
} from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { DecimalColumn, ForeignKeyColumn } from '../column-helpers';
import { ListingStatus } from '../enums';
import { Room } from './room.entity';
import { ServiceFee } from './service-fee.entity';
import { User } from './user.entity';

/**
 * A boarding house ("dãy trọ / khu trọ") owned by one landlord.
 * Address follows the 2-level administrative model (province -> ward) effective 01/07/2025.
 */
@Entity({ name: 'boarding_houses' })
@Index('uq_boarding_houses_landlord_name', ['landlordId', 'name'], { unique: true })
@Index('idx_boarding_houses_landlord', ['landlordId', 'listingStatus'])
@Index('idx_boarding_houses_search', ['listingStatus', 'provinceName', 'wardName'])
@Index('idx_boarding_houses_geo', ['latitude', 'longitude'])
@Check('chk_boarding_houses_billing_day', '`billing_day` BETWEEN 1 AND 28')
@Check('chk_boarding_houses_due_days', '`payment_due_days` BETWEEN 0 AND 31')
@Check('chk_boarding_houses_lat', '`latitude` BETWEEN -90 AND 90')
@Check('chk_boarding_houses_lng', '`longitude` BETWEEN -180 AND 180')
export class BoardingHouse extends AuditableEntity {
  @ForeignKeyColumn({ name: 'landlord_id' })
  landlordId!: number;

  @ManyToOne(() => User, (user) => user.boardingHouses, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'landlord_id', foreignKeyConstraintName: 'fk_boarding_houses_landlord' })
  landlord!: Relation<User>;

  @Column({ name: 'name', type: 'varchar', length: 150 })
  name!: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description!: string | null;

  /** House number + street. */
  @Column({ name: 'address_line', type: 'varchar', length: 255 })
  addressLine!: string;

  /** Official administrative codes (optional until an official 2025 code list is imported). */
  @Column({ name: 'province_code', type: 'varchar', length: 10, nullable: true })
  provinceCode!: string | null;

  @Column({ name: 'ward_code', type: 'varchar', length: 10, nullable: true })
  wardCode!: string | null;

  /** Display names after the 01/07/2025 reform (34 provinces, ward level only). */
  @Column({ name: 'province_name', type: 'varchar', length: 100 })
  provinceName!: string;

  @Column({ name: 'ward_name', type: 'varchar', length: 100 })
  wardName!: string;

  @DecimalColumn({ name: 'latitude', precision: 10, scale: 7 })
  latitude!: number;

  @DecimalColumn({ name: 'longitude', precision: 10, scale: 7 })
  longitude!: number;

  /** Day of month the landlord closes meter readings (1-28 to avoid February issues). */
  @Column({ name: 'billing_day', type: 'tinyint', unsigned: true, default: 5 })
  billingDay!: number;

  /** Days after issue date before an invoice becomes overdue. */
  @Column({ name: 'payment_due_days', type: 'tinyint', unsigned: true, default: 5 })
  paymentDueDays!: number;

  @Column({ name: 'rules', type: 'text', nullable: true })
  rules!: string | null;

  /** Bank BIN used to build VietQR payment codes. */
  @Column({ name: 'payout_bank_bin', type: 'char', length: 6, nullable: true })
  payoutBankBin!: string | null;

  @Column({ name: 'payout_account_no', type: 'varchar', length: 30, nullable: true })
  payoutAccountNo!: string | null;

  @Column({ name: 'payout_account_name', type: 'varchar', length: 100, nullable: true })
  payoutAccountName!: string | null;

  @Column({ name: 'listing_status', type: 'enum', enum: ListingStatus, default: ListingStatus.DRAFT })
  listingStatus!: ListingStatus;

  @Column({ name: 'reject_reason', type: 'varchar', length: 500, nullable: true })
  rejectReason!: string | null;

  @Column({ name: 'approved_at', type: 'datetime', nullable: true })
  approvedAt!: Date | null;

  @DeleteDateColumn({ name: 'deleted_at', type: 'datetime', precision: 3, nullable: true })
  deletedAt!: Date | null;

  @OneToMany(() => Room, (room) => room.boardingHouse)
  rooms!: Relation<Room[]>;

  @OneToMany(() => ServiceFee, (fee) => fee.boardingHouse)
  serviceFees!: Relation<ServiceFee[]>;
}
