import { io, type Socket } from 'socket.io-client';
import { API_URL, getAccessToken, refreshSession } from './api/client';

export interface RealtimeNotification {
  id: number;
  type: string;
  title: string;
  body: string;
  refType: 'INVOICE' | 'PAYMENT' | 'APPOINTMENT' | 'INCIDENT' | 'CONTRACT' | 'BOARDING_HOUSE' | null;
  refId: number | null;
  isRead: boolean;
  createdAt: string;
}

/** Mirrors ServerToClientEvents in backend/src/modules/notifications/notification.types.ts. */
interface ServerToClientEvents {
  'notification:new': (payload: RealtimeNotification) => void;
  'notification:unread-count': (payload: { count: number }) => void;
  'billing:completed': (payload: { boardingHouseId: number; period: string; succeeded: number; failedInvoiceIds: number[] }) => void;
}

export type RealtimeSocket = Socket<ServerToClientEvents, Record<string, never>>;

/**
 * One socket per logged-in tab. `auth` is a function so every (re)connection sends the current access
 * token; when the server rejects an expired token we refresh it once and let socket.io reconnect.
 */
export function connectRealtime(): RealtimeSocket {
  const socket: RealtimeSocket = io(`${API_URL}/notifications`, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: (callback) => callback({ token: getAccessToken() ?? '' }),
    reconnectionDelayMax: 10_000,
  });

  let refreshing = false;
  socket.on('disconnect', (reason) => {
    // "io server disconnect" = the gateway rejected the token: refresh, then reconnect manually.
    if (reason === 'io server disconnect' && !refreshing) {
      refreshing = true;
      void refreshSession().then((session) => {
        refreshing = false;
        if (session !== null) {
          socket.connect();
        }
      });
    }
  });

  return socket;
}

/** Window event re-broadcast by NotificationBell so pages can refresh without opening a second socket. */
export const NOTIFICATION_EVENT = 'pltro:notification';

export function onRealtimeNotification(handler: (notification: RealtimeNotification) => void): () => void {
  const listener = (event: Event): void => {
    if (event instanceof CustomEvent) {
      handler(event.detail as RealtimeNotification);
    }
  };
  window.addEventListener(NOTIFICATION_EVENT, listener);
  return () => window.removeEventListener(NOTIFICATION_EVENT, listener);
}
