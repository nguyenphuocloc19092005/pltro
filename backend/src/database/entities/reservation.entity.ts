import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn, MoneyColumn } from '../column-helpers';
import { ReservationStatus } from '../enums';
import { Room } from './room.entity';
import { User } from './user.entity';

/** Holding deposit ("cọc giữ chỗ") placed before the contract is signed. */
@Entity({ name: 'reservations' })
@Index('uq_reservations_active_room', ['activeRoomKey'], { unique: true })
@Index('idx_reservations_room_status', ['roomId', 'status'])
@Index('idx_reservations_tenant_status', ['tenantId', 'status'])
@Index('idx_reservations_status_expires', ['status', 'expiresAt'])
@Check('chk_reservations_amount', '`amount` > 0')
export class Reservation extends AuditableEntity {
  @ForeignKeyColumn({ name: 'room_id' })
  roomId!: number;

  @ManyToOne(() => Room, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_reservations_room' })
  room!: Relation<Room>;

  @ForeignKeyColumn({ name: 'tenant_id' })
  tenantId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'tenant_id', foreignKeyConstraintName: 'fk_reservations_tenant' })
  tenant!: Relation<User>;

  @MoneyColumn({ name: 'amount' })
  amount!: number;

  @Column({ name: 'expires_at', type: 'datetime' })
  expiresAt!: Date;

  @Column({ name: 'status', type: 'enum', enum: ReservationStatus, default: ReservationStatus.PENDING_PAYMENT })
  status!: ReservationStatus;

  @Column({ name: 'note', type: 'varchar', length: 500, nullable: true })
  note!: string | null;

  /**
   * Generated: room_id while the reservation is still holding the room, otherwise NULL.
   * The unique index on it guarantees at most one holding reservation per room
   * (MySQL allows multiple NULLs in a unique index).
   */
  @Column({
    name: 'active_room_key',
    type: 'int',
    unsigned: true,
    nullable: true,
    generatedType: 'STORED',
    asExpression: "CASE WHEN `status` IN ('PENDING_PAYMENT', 'PAID') THEN `room_id` ELSE NULL END",
    insert: false,
    update: false,
  })
  readonly activeRoomKey!: number | null;
}
