import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn } from '../column-helpers';
import { BoardingHouse } from './boarding-house.entity';
import { Contract } from './contract.entity';
import { Room } from './room.entity';
import { User } from './user.entity';

/** Tenant review of a stay. One per contract, so only real tenants can review. */
@Entity({ name: 'room_reviews' })
@Index('uq_room_reviews_contract', ['contractId'], { unique: true })
@Index('idx_room_reviews_house_created', ['boardingHouseId', 'createdAt'])
@Index('idx_room_reviews_tenant', ['tenantId'])
@Check('chk_room_reviews_rating', '`rating` BETWEEN 1 AND 5')
export class RoomReview extends AuditableEntity {
  @ForeignKeyColumn({ name: 'contract_id' })
  contractId!: number;

  @ManyToOne(() => Contract, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'contract_id', foreignKeyConstraintName: 'fk_room_reviews_contract' })
  contract!: Relation<Contract>;

  @ForeignKeyColumn({ name: 'boarding_house_id' })
  boardingHouseId!: number;

  @ManyToOne(() => BoardingHouse, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'boarding_house_id', foreignKeyConstraintName: 'fk_room_reviews_boarding_house' })
  boardingHouse!: Relation<BoardingHouse>;

  @ForeignKeyColumn({ name: 'room_id' })
  roomId!: number;

  @ManyToOne(() => Room, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_room_reviews_room' })
  room!: Relation<Room>;

  @ForeignKeyColumn({ name: 'tenant_id' })
  tenantId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'tenant_id', foreignKeyConstraintName: 'fk_room_reviews_tenant' })
  tenant!: Relation<User>;

  @Column({ name: 'rating', type: 'tinyint', unsigned: true })
  rating!: number;

  @Column({ name: 'comment', type: 'varchar', length: 1000 })
  comment!: string;

  @Column({ name: 'landlord_reply', type: 'varchar', length: 1000, nullable: true })
  landlordReply!: string | null;

  @Column({ name: 'replied_at', type: 'datetime', nullable: true })
  repliedAt!: Date | null;
}
