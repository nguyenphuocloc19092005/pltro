import { CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { ForeignKeyColumn } from '../column-helpers';
import { Room } from './room.entity';
import { User } from './user.entity';

/** Room saved by a tenant ("Phòng yêu thích"). */
@Entity({ name: 'favorite_rooms' })
@Index('uq_favorite_rooms_user_room', ['userId', 'roomId'], { unique: true })
@Index('idx_favorite_rooms_user_created', ['userId', 'createdAt'])
export class FavoriteRoom {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id!: number;

  @ForeignKeyColumn({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'fk_favorite_rooms_user' })
  user!: Relation<User>;

  @ForeignKeyColumn({ name: 'room_id' })
  roomId!: number;

  @ManyToOne(() => Room, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'room_id', foreignKeyConstraintName: 'fk_favorite_rooms_room' })
  room!: Relation<Room>;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
