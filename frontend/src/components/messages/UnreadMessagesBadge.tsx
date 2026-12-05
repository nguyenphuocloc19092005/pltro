'use client';

import { useEffect, useState } from 'react';
import { messagesApi } from '@/lib/api/messages';
import { onMessageUnreadCount } from '@/lib/realtime';

/** Live number of unread direct messages, next to "Tin nhắn" in navigation. */
export function UnreadMessagesBadge({ className = '' }: { className?: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    messagesApi
      .unreadCount()
      .then((result) => {
        if (!cancelled) setCount(result.count);
      })
      .catch(() => undefined);
    const unsubscribe = onMessageUnreadCount(setCount);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  if (count === 0) {
    return null;
  }
  return (
    <span
      className={`tabular rounded-full bg-danger px-1.5 text-xs font-semibold leading-5 text-white ${className}`}
      aria-label={`${count} tin nhắn chưa đọc`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
