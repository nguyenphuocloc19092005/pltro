import { Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AuditableEntity } from '../base.entity';
import { ForeignKeyColumn } from '../column-helpers';
import { NotificationRefType, NotificationType } from '../enums';
import { User } from './user.entity';

/** Persisted notification; Socket.IO only pushes it, REST serves history and unread count. */
@Entity({ name: 'notifications' })
/** Unread badge + "unread first" list. */
@Index('idx_notifications_user_read_created', ['userId', 'isRead', 'createdAt'])
/** Full history, newest first. */
@Index('idx_notifications_user_created', ['userId', 'createdAt'])
export class Notification extends AuditableEntity {
  @ForeignKeyColumn({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => User, (user) => user.notifications, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_notifications_user' })
  user!: Relation<User>;

  @Column({ name: 'type', type: 'enum', enum: NotificationType })
  type!: NotificationType;

  @Column({ name: 'title', type: 'varchar', length: 150 })
  title!: string;

  @Column({ name: 'body', type: 'varchar', length: 1000 })
  body!: string;

  /** Polymorphic reference (no FK) so the client can deep-link, e.g. INVOICE #123. */
  @Column({ name: 'ref_type', type: 'enum', enum: NotificationRefType, nullable: true })
  refType!: NotificationRefType | null;

  @Column({ name: 'ref_id', type: 'int', unsigned: true, nullable: true })
  refId!: number | null;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead!: boolean;

  @Column({ name: 'read_at', type: 'datetime', nullable: true })
  readAt!: Date | null;
}
