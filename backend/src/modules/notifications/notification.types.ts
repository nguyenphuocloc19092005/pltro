import type { NotificationRefType, NotificationType, UserRole } from '../../database/enums';

export interface NotificationPayload {
  id: number;
  type: NotificationType;
  title: string;
  body: string;
  refType: NotificationRefType | null;
  refId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface BillingCompletedPayload {
  boardingHouseId: number;
  period: string;
  succeeded: number;
  failedInvoiceIds: number[];
}

/** Direct message between a tenant and a landlord (modules/messages). */
export interface DirectMessagePayload {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string;
}

/** Events pushed from server to browser. Shared contract with the Next.js client. */
export interface ServerToClientEvents {
  'notification:new': (payload: NotificationPayload) => void;
  'notification:unread-count': (payload: { count: number }) => void;
  'billing:completed': (payload: BillingCompletedPayload) => void;
  'message:new': (payload: DirectMessagePayload) => void;
  'message:unread-count': (payload: { count: number }) => void;
}

/** The client only listens; reads are done via REST. */
export type ClientToServerEvents = Record<string, never>;
export type InterServerEvents = Record<string, never>;

export interface SocketData {
  userId: number;
  role: UserRole;
}

export interface CreateNotificationInput {
  userId: number;
  type: NotificationType;
  title: string;
  body: string;
  refType?: NotificationRefType;
  refId?: number;
  /** Also send an email (default true; EMAIL_NOTIFICATIONS=false turns email off globally). */
  email?: boolean;
  /** Files attached to the email, e.g. the invoice PDF. */
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
  /** Extra sentence shown only in the email. */
  emailNote?: string;
}

export const userRoom = (userId: number): string => `user:${userId}`;
