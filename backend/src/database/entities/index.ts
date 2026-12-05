import { Appointment } from './appointment.entity';
import { BoardingHouse } from './boarding-house.entity';
import { ChatMessage } from './chat-message.entity';
import { ChatSession } from './chat-session.entity';
import { Contract } from './contract.entity';
import { ConversationMessage } from './conversation-message.entity';
import { Conversation } from './conversation.entity';
import { FavoriteRoom } from './favorite-room.entity';
import { Incident } from './incident.entity';
import { InvoiceItem } from './invoice-item.entity';
import { Invoice } from './invoice.entity';
import { Notification } from './notification.entity';
import { Payment } from './payment.entity';
import { PasswordResetToken } from './password-reset-token.entity';
import { RefreshToken } from './refresh-token.entity';
import { Reservation } from './reservation.entity';
import { RoomReview } from './room-review.entity';
import { Room } from './room.entity';
import { ServiceFee } from './service-fee.entity';
import { User } from './user.entity';
import { UtilityReading } from './utility-reading.entity';

export {
  Appointment,
  BoardingHouse,
  ChatMessage,
  ChatSession,
  Contract,
  Conversation,
  ConversationMessage,
  FavoriteRoom,
  Incident,
  Invoice,
  InvoiceItem,
  Notification,
  Payment,
  RefreshToken,
  PasswordResetToken,
  Reservation,
  Room,
  RoomReview,
  ServiceFee,
  User,
  UtilityReading,
};

export const ENTITIES = [
  User,
  BoardingHouse,
  ServiceFee,
  Room,
  Reservation,
  Contract,
  UtilityReading,
  Invoice,
  InvoiceItem,
  Payment,
  Incident,
  Appointment,
  Notification,
  RefreshToken,
  PasswordResetToken,
  ChatSession,
  ChatMessage,
  FavoriteRoom,
  RoomReview,
  Conversation,
  ConversationMessage,
] as const;
