import type { RoomAmenity } from './entities/room.entity';

/** Booking being collected across several chat turns. */
export interface PendingBooking {
  roomId: number | null;
  roomCode: string | null;
  houseName: string | null;
  /** 'YYYY-MM-DD' (Vietnam time) */
  date: string | null;
  /** 'HH:mm' (Vietnam time) */
  time: string | null;
  awaitingConfirmation: boolean;
  updatedAt: string;
}

/** Stored in chat_sessions.context (JSON). */
export interface ChatSessionContext {
  /** Room ids of the latest search, in display order ("phòng số 2" = index 1). */
  lastResultRoomIds: number[];
  pendingBooking: PendingBooking | null;
}

export interface RoomCard {
  roomId: number;
  roomCode: string;
  houseId: number;
  houseName: string;
  address: string;
  price: number;
  deposit: number;
  areaM2: number;
  maxOccupants: number;
  amenities: RoomAmenity[];
  thumbnailUrl: string | null;
  distanceKm: number | null;
}

export type QuickReplyPayload = 'CONFIRM_BOOKING' | 'CANCEL_BOOKING' | 'LOGIN';

export interface QuickReply {
  label: string;
  payload: QuickReplyPayload;
}

/** Stored in chat_messages.metadata (JSON) and rendered by the chat widget. */
export interface ChatMessageMetadata {
  rooms?: RoomCard[];
  quickReplies?: QuickReply[];
  appointmentId?: number;
  engine?: 'llm' | 'rules' | 'fallback';
  sources?: string[];
}

export const emptyChatContext = (): ChatSessionContext => ({ lastResultRoomIds: [], pendingBooking: null });
