import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn } from '../column-helpers';
import { AppointmentStatus, BookingSource } from '../enums';
import { BoardingHouse } from './boarding-house.entity';
import { Room } from './room.entity';
import { User } from './user.entity';

/** Room viewing appointment ("lịch xem phòng"). Overlap checks run in ViewingService. */
@Entity({ name: 'appointments' })
/** Slot conflict check for a room. */
@Index('idx_appointments_room_scheduled', ['roomId', 'scheduledAt'])
@Index('idx_appointments_tenant_scheduled', ['tenantId', 'scheduledAt'])
/** Landlord calendar per house. */
@Index('idx_appointments_house_status_scheduled', ['boardingHouseId', 'status', 'scheduledAt'])
/** Reminder cron: CONFIRMED appointments in the next 2 hours. */
@Index('idx_appointments_status_scheduled', ['status', 'scheduledAt'])
@Check('chk_appointments_duration', '`duration_minutes` BETWEEN 15 AND 120')
export class Appointment extends AuditableEntity {
  @ForeignKeyColumn({ name: 'room_id' })
  roomId!: number;

  @ManyToOne(() => Room, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_appointments_room' })
  room!: Relation<Room>;

  @ForeignKeyColumn({ name: 'boarding_house_id' })
  boardingHouseId!: number;

  @ManyToOne(() => BoardingHouse, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'boarding_house_id', foreignKeyConstraintName: 'fk_appointments_boarding_house' })
  boardingHouse!: Relation<BoardingHouse>;

  @ForeignKeyColumn({ name: 'tenant_id' })
  tenantId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'tenant_id', foreignKeyConstraintName: 'fk_appointments_tenant' })
  tenant!: Relation<User>;

  /** Stored in UTC. */
  @Column({ name: 'scheduled_at', type: 'datetime' })
  scheduledAt!: Date;

  @Column({ name: 'duration_minutes', type: 'smallint', unsigned: true, default: 30 })
  durationMinutes!: number;

  @Column({ name: 'status', type: 'enum', enum: AppointmentStatus, default: AppointmentStatus.PENDING })
  status!: AppointmentStatus;

  @Column({ name: 'source', type: 'enum', enum: BookingSource, default: BookingSource.WEB })
  source!: BookingSource;

  @Column({ name: 'tenant_note', type: 'varchar', length: 500, nullable: true })
  tenantNote!: string | null;

  @Column({ name: 'landlord_note', type: 'varchar', length: 500, nullable: true })
  landlordNote!: string | null;

  @Column({ name: 'cancelled_reason', type: 'varchar', length: 500, nullable: true })
  cancelledReason!: string | null;

  @Column({ name: 'reminded_at', type: 'datetime', nullable: true })
  remindedAt!: Date | null;
}
