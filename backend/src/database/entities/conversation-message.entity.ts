import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { ForeignKeyColumn } from '../column-helpers';
import { Conversation } from './conversation.entity';
import { User } from './user.entity';

@Entity({ name: 'conversation_messages' })
@Index('idx_conversation_messages_conversation', ['conversationId', 'id'])
@Index('idx_conversation_messages_sender_created', ['senderId', 'createdAt'])
export class ConversationMessage {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id!: number;

  @ForeignKeyColumn({ name: 'conversation_id' })
  conversationId!: number;

  @ManyToOne(() => Conversation, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'conversation_id', foreignKeyConstraintName: 'fk_conversation_messages_conversation' })
  conversation!: Relation<Conversation>;

  @ForeignKeyColumn({ name: 'sender_id' })
  senderId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'sender_id', foreignKeyConstraintName: 'fk_conversation_messages_sender' })
  sender!: Relation<User>;

  @Column({ name: 'body', type: 'text' })
  body!: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
