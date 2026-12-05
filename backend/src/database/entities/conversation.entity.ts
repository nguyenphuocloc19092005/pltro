import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn } from '../column-helpers';
import { Room } from './room.entity';
import { User } from './user.entity';

/** Direct chat thread between one tenant and one landlord (one thread per pair). */
@Entity({ name: 'conversations' })
@Index('uq_conversations_tenant_landlord', ['tenantId', 'landlordId'], { unique: true })
@Index('idx_conversations_landlord_last', ['landlordId', 'lastMessageAt'])
@Index('idx_conversations_tenant_last', ['tenantId', 'lastMessageAt'])
export class Conversation extends AuditableEntity {
  @ForeignKeyColumn({ name: 'tenant_id' })
  tenantId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'tenant_id', foreignKeyConstraintName: 'fk_conversations_tenant' })
  tenant!: Relation<User>;

  @ForeignKeyColumn({ name: 'landlord_id' })
  landlordId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'landlord_id', foreignKeyConstraintName: 'fk_conversations_landlord' })
  landlord!: Relation<User>;

  /** Room the tenant last asked about; shown as context in the thread header. */
  @ForeignKeyColumn({ name: 'room_id', nullable: true })
  roomId!: number | null;

  @ManyToOne(() => Room, { onDelete: 'SET NULL', onUpdate: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_conversations_room' })
  room!: Relation<Room> | null;

  @Column({ name: 'last_message_at', type: 'datetime', precision: 3, nullable: true })
  lastMessageAt!: Date | null;

  @Column({ name: 'last_message_preview', type: 'varchar', length: 200, nullable: true })
  lastMessagePreview!: string | null;

  /** Id of the last message each side has seen; unread = messages from the other side with a larger id. */
  @Column({ name: 'tenant_last_read_id', type: 'int', unsigned: true, default: 0 })
  tenantLastReadId!: number;

  @Column({ name: 'landlord_last_read_id', type: 'int', unsigned: true, default: 0 })
  landlordLastReadId!: number;
}
