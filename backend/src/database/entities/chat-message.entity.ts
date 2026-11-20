import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import type { ChatMessageMetadata } from '../chat-json.types';
import { ChatRole } from '../enums';
import { ChatSession } from './chat-session.entity';

@Entity({ name: 'chat_messages' })
@Index('idx_chat_messages_session', ['sessionId', 'id'])
export class ChatMessage {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id!: number;

  @Column({ name: 'session_id', type: 'char', length: 36 })
  sessionId!: string;

  @ManyToOne(() => ChatSession, (session) => session.messages, { onDelete: 'CASCADE', onUpdate: 'RESTRICT' })
  @JoinColumn({ name: 'session_id', foreignKeyConstraintName: 'fk_chat_messages_session' })
  session!: Relation<ChatSession>;

  @Column({ name: 'role', type: 'enum', enum: ChatRole })
  role!: ChatRole;

  @Column({ name: 'content', type: 'text' })
  content!: string;

  /** Intent detected by the AI service (for analytics / thesis evaluation). */
  @Column({ name: 'intent', type: 'varchar', length: 30, nullable: true })
  intent!: string | null;

  @Column({ name: 'metadata', type: 'json', nullable: true })
  metadata!: ChatMessageMetadata | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
