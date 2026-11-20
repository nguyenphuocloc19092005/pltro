import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, OneToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn, MoneyColumn } from '../column-helpers';
import { ChargeType, ContractStatus, DepositStatus, UtilityType } from '../enums';
import { BoardingHouse } from './boarding-house.entity';
import { Invoice } from './invoice.entity';
import { Reservation } from './reservation.entity';
import { Room } from './room.entity';
import { User } from './user.entity';
import { UtilityReading } from './utility-reading.entity';

/** Service prices frozen at signing time, so later price changes do not affect this contract. */
export interface ContractServiceSnapshot {
  serviceFeeId: number;
  name: string;
  chargeType: ChargeType;
  utilityType: UtilityType | null;
  unitPrice: number;
  unit: string;
  /** Quantity for PER_ROOM services (e.g. 2 motorbikes). Ignored for PER_PERSON/METERED. */
  quantity: number;
}

/** Co-tenants living in the room, used for temporary residence registration. */
export interface ContractOccupant {
  fullName: string;
  phone: string | null;
  /** Encrypted citizen ID. */
  citizenIdEncrypted: string | null;
  residenceRegistered: boolean;
}

@Entity({ name: 'contracts' })
@Index('uq_contracts_code', ['code'], { unique: true })
@Index('uq_contracts_reservation', ['reservationId'], { unique: true })
@Index('uq_contracts_active_room', ['activeRoomKey'], { unique: true })
@Index('idx_contracts_room_start', ['roomId', 'startDate'])
@Index('idx_contracts_tenant_status', ['tenantId', 'status'])
@Index('idx_contracts_house_status_end', ['boardingHouseId', 'status', 'endDate'])
@Check('chk_contracts_dates', '`end_date` > `start_date`')
@Check('chk_contracts_rent', '`monthly_rent` >= 0')
@Check('chk_contracts_deposit', '`deposit_amount` >= 0')
@Check('chk_contracts_deposit_refunded', '`deposit_refunded` BETWEEN 0 AND `deposit_amount`')
@Check('chk_contracts_occupants', '`occupant_count` >= 1')
@Check('chk_contracts_init_indexes', '`init_electric_index` >= 0 AND `init_water_index` >= 0')
export class Contract extends AuditableEntity {
  /** Human readable code, e.g. HD-2026-000123. */
  @Column({ name: 'code', type: 'varchar', length: 30 })
  code!: string;

  @ForeignKeyColumn({ name: 'room_id' })
  roomId!: number;

  @ManyToOne(() => Room, (room) => room.contracts, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_contracts_room' })
  room!: Relation<Room>;

  /** Denormalized from rooms (immutable) to filter contracts per house without a join. */
  @ForeignKeyColumn({ name: 'boarding_house_id' })
  boardingHouseId!: number;

  @ManyToOne(() => BoardingHouse, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'boarding_house_id', foreignKeyConstraintName: 'fk_contracts_boarding_house' })
  boardingHouse!: Relation<BoardingHouse>;

  /** Primary tenant who signs the contract. */
  @ForeignKeyColumn({ name: 'tenant_id' })
  tenantId!: number;

  @ManyToOne(() => User, (user) => user.contracts, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'tenant_id', foreignKeyConstraintName: 'fk_contracts_tenant' })
  tenant!: Relation<User>;

  @ForeignKeyColumn({ name: 'reservation_id', nullable: true })
  reservationId!: number | null;

  @OneToOne(() => Reservation, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'reservation_id', foreignKeyConstraintName: 'fk_contracts_reservation' })
  reservation!: Relation<Reservation> | null;

  /** 'YYYY-MM-DD' (DATE columns are returned as strings via mysql2 dateStrings). */
  @Column({ name: 'start_date', type: 'date' })
  startDate!: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate!: string;

  @MoneyColumn({ name: 'monthly_rent' })
  monthlyRent!: number;

  @MoneyColumn({ name: 'deposit_amount' })
  depositAmount!: number;

  @Column({ name: 'deposit_status', type: 'enum', enum: DepositStatus, default: DepositStatus.HELD })
  depositStatus!: DepositStatus;

  @MoneyColumn({ name: 'deposit_refunded', default: 0 })
  depositRefunded!: number;

  @Column({ name: 'occupant_count', type: 'tinyint', unsigned: true, default: 1 })
  occupantCount!: number;

  @Column({ name: 'occupants', type: 'json' })
  occupants!: ContractOccupant[];

  @Column({ name: 'service_snapshot', type: 'json' })
  serviceSnapshot!: ContractServiceSnapshot[];

  /** Meter indexes at handover — the "old index" of the first billing period. */
  @Column({ name: 'init_electric_index', type: 'int' })
  initElectricIndex!: number;

  @Column({ name: 'init_water_index', type: 'int' })
  initWaterIndex!: number;

  @Column({ name: 'status', type: 'enum', enum: ContractStatus, default: ContractStatus.DRAFT })
  status!: ContractStatus;

  @Column({ name: 'signed_at', type: 'datetime', nullable: true })
  signedAt!: Date | null;

  @Column({ name: 'terminated_at', type: 'datetime', nullable: true })
  terminatedAt!: Date | null;

  @Column({ name: 'termination_note', type: 'varchar', length: 1000, nullable: true })
  terminationNote!: string | null;

  @Column({ name: 'pdf_url', type: 'varchar', length: 500, nullable: true })
  pdfUrl!: string | null;

  /**
   * Generated: room_id when ACTIVE, otherwise NULL.
   * Unique index => a room can never have two ACTIVE contracts at the same time.
   */
  @Column({
    name: 'active_room_key',
    type: 'int',
    unsigned: true,
    nullable: true,
    generatedType: 'STORED',
    asExpression: "CASE WHEN `status` = 'ACTIVE' THEN `room_id` ELSE NULL END",
    insert: false,
    update: false,
  })
  readonly activeRoomKey!: number | null;

  @OneToMany(() => UtilityReading, (reading) => reading.contract)
  utilityReadings!: Relation<UtilityReading[]>;

  @OneToMany(() => Invoice, (invoice) => invoice.contract)
  invoices!: Relation<Invoice[]>;
}
