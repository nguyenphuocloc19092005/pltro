import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn } from '../column-helpers';
import { IncidentPriority, IncidentStatus } from '../enums';
import { BoardingHouse } from './boarding-house.entity';
import { Contract } from './contract.entity';
import { Room } from './room.entity';
import { User } from './user.entity';

/** Maintenance / incident report ("báo cáo sự cố"). */
@Entity({ name: 'incidents' })
@Index('idx_incidents_house_status_created', ['boardingHouseId', 'status', 'createdAt'])
@Index('idx_incidents_room_created', ['roomId', 'createdAt'])
@Index('idx_incidents_reporter_created', ['reporterId', 'createdAt'])
export class Incident extends AuditableEntity {
  @ForeignKeyColumn({ name: 'room_id' })
  roomId!: number;

  @ManyToOne(() => Room, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_incidents_room' })
  room!: Relation<Room>;

  @ForeignKeyColumn({ name: 'boarding_house_id' })
  boardingHouseId!: number;

  @ManyToOne(() => BoardingHouse, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'boarding_house_id', foreignKeyConstraintName: 'fk_incidents_boarding_house' })
  boardingHouse!: Relation<BoardingHouse>;

  @ForeignKeyColumn({ name: 'contract_id', nullable: true })
  contractId!: number | null;

  @ManyToOne(() => Contract, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'contract_id', foreignKeyConstraintName: 'fk_incidents_contract' })
  contract!: Relation<Contract> | null;

  @ForeignKeyColumn({ name: 'reporter_id' })
  reporterId!: number;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'reporter_id', foreignKeyConstraintName: 'fk_incidents_reporter' })
  reporter!: Relation<User>;

  @Column({ name: 'title', type: 'varchar', length: 150 })
  title!: string;

  @Column({ name: 'description', type: 'text' })
  description!: string;

  @Column({ name: 'image_urls', type: 'json' })
  imageUrls!: string[];

  @Column({ name: 'priority', type: 'enum', enum: IncidentPriority, default: IncidentPriority.MEDIUM })
  priority!: IncidentPriority;

  @Column({ name: 'status', type: 'enum', enum: IncidentStatus, default: IncidentStatus.OPEN })
  status!: IncidentStatus;

  @Column({ name: 'landlord_response', type: 'text', nullable: true })
  landlordResponse!: string | null;

  @Column({ name: 'resolved_at', type: 'datetime', nullable: true })
  resolvedAt!: Date | null;
}
