'use client';

import { Bell } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthProvider';
import {
  connectRealtime,
  MESSAGE_EVENT,
  MESSAGE_UNREAD_EVENT,
  NOTIFICATION_EVENT,
  type RealtimeNotification,
} from '@/lib/realtime';
import type { DirectMessage } from '@/lib/api/messages';

interface NotificationPage {
  items: RealtimeNotification[];
  total: number;
}

const relativeTime = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' });

function timeAgo(iso: string): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return relativeTime.format(Math.round(seconds / size), unit);
    }
  }
  return 'vừa xong';
}

interface NotificationBellProps {
  /** Which side the dropdown opens to (sidebar = right, header = left). */
  align?: 'left' | 'right';
}

/**
 * Unread badge + dropdown. History comes from REST; new items arrive over Socket.IO and
 * show a short toast so the user notices them without opening the panel.
 */
export function NotificationBell({ align = 'right' }: NotificationBellProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<RealtimeNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<RealtimeNotification | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user === null) {
      return;
    }
    let cancelled = false;
    void apiFetch<NotificationPage>('/api/notifications?limit=15').then((page) => {
      if (!cancelled) setItems(page.items);
    });
    void apiFetch<{ count: number }>('/api/notifications/unread-count').then((result) => {
      if (!cancelled) setUnread(result.count);
    });

    const socket = connectRealtime();
    socket.on('notification:new', (notification) => {
      setItems((current) => [notification, ...current.filter((item) => item.id !== notification.id)].slice(0, 30));
      setToast(notification);
      window.dispatchEvent(new CustomEvent<RealtimeNotification>(NOTIFICATION_EVENT, { detail: notification }));
    });
    socket.on('notification:unread-count', ({ count }) => setUnread(count));
    // Direct messages share this socket; pages listen through window events (see onRealtimeMessage).
    socket.on('message:new', (message) => {
      window.dispatchEvent(new CustomEvent<DirectMessage>(MESSAGE_EVENT, { detail: message }));
    });
    socket.on('message:unread-count', (payload) => {
      window.dispatchEvent(new CustomEvent<{ count: number }>(MESSAGE_UNREAD_EVENT, { detail: payload }));
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [user]);

  useEffect(() => {
    if (toast === null) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent | KeyboardEvent): void => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (user === null) {
    return null;
  }

  const isLandlord = user.role !== 'TENANT';
  const linkFor = (notification: RealtimeNotification): string | null => {
    switch (notification.refType) {
      case 'INVOICE':
      case 'PAYMENT':
        return isLandlord ? '/chu-tro/hoa-don' : '/toi/hoa-don';
      case 'CONTRACT':
        if (!isLandlord) return '/toi/hop-dong';
        return notification.refId !== null ? `/chu-tro/hop-dong/${notification.refId}` : null;
      case 'BOARDING_HOUSE':
        return notification.refId !== null ? `/chu-tro/day-tro/${notification.refId}` : null;
      case 'APPOINTMENT':
        return isLandlord ? '/chu-tro/lich-xem' : '/toi/lich-xem';
      case 'INCIDENT':
        return isLandlord ? '/chu-tro/su-co' : '/toi/su-co';
      default:
        return null;
    }
  };

  const openNotification = async (notification: RealtimeNotification): Promise<void> => {
    if (!notification.isRead) {
      setItems((current) => current.map((item) => (item.id === notification.id ? { ...item, isRead: true } : item)));
      await apiFetch<void>(`/api/notifications/${notification.id}/read`, { method: 'PATCH' }).catch(() => undefined);
    }
    const href = linkFor(notification);
    setOpen(false);
    setToast(null);
    if (href !== null) router.push(href);
  };

  const markAllRead = async (): Promise<void> => {
    setItems((current) => current.map((item) => ({ ...item, isRead: true })));
    setUnread(0);
    await apiFetch<void>('/api/notifications/read-all', { method: 'PATCH' }).catch(() => undefined);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
        className="relative flex size-10 items-center justify-center rounded-full text-ink-soft hover:bg-surface hover:text-ink"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="tabular absolute right-1 top-1 min-w-[18px] rounded-full bg-danger px-1 text-center text-[11px] font-semibold leading-[18px] text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`absolute top-12 z-[1500] w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-white shadow-float ${
            align === 'right' ? 'left-0' : 'right-0'
          }`}
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-semibold">Thông báo</p>
            {unread > 0 && (
              <button type="button" onClick={() => void markAllRead()} className="text-sm font-medium text-brand hover:underline">
                Đánh dấu đã đọc
              </button>
            )}
          </div>
          <ul className="max-h-[420px] overflow-y-auto py-1">
            {items.length === 0 && <li className="px-4 py-6 text-sm text-ink-soft">Chưa có thông báo nào.</li>}
            {items.map((notification) => (
              <li key={notification.id}>
                <button
                  type="button"
                  onClick={() => void openNotification(notification)}
                  className="flex w-full gap-3 px-4 py-3 text-left hover:bg-surface"
                >
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${notification.isRead ? 'bg-transparent' : 'bg-brand'}`}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${notification.isRead ? 'text-ink-soft' : 'font-semibold'}`}>
                      {notification.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-soft">{notification.body}</span>
                    <span className="mt-1 block text-xs text-ink-faint">{timeAgo(notification.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {toast !== null && !open && (
        <button
          type="button"
          role="status"
          onClick={() => void openNotification(toast)}
          className="fixed bottom-24 right-6 z-[1600] w-[340px] max-w-[calc(100vw-3rem)] rounded-2xl border border-line bg-white p-4 text-left shadow-float"
        >
          <span className="block text-sm font-semibold">{toast.title}</span>
          <span className="mt-1 block text-sm text-ink-soft">{toast.body}</span>
        </button>
      )}
    </div>
  );
}
