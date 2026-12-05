'use client';

import { MessageCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { messagesApi } from '@/lib/api/messages';
import { useAuth } from '@/lib/auth/AuthProvider';

/** Room page: opens the chat thread with the landlord. Hidden for landlords and admins. */
export function MessageLandlordButton({ roomId }: { roomId: number }) {
  const { user, status } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'loading' || (user !== null && user.role !== 'TENANT')) {
    return null;
  }

  const handleClick = async (): Promise<void> => {
    if (user === null) {
      router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const conversation = await messagesApi.start(roomId);
      router.push(`/toi/tin-nhan?c=${conversation.id}`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không mở được cuộc trò chuyện');
      setBusy(false);
    }
  };

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={busy}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-white text-sm font-semibold hover:border-ink disabled:text-ink-faint"
      >
        <MessageCircle className="size-4" aria-hidden />
        {busy ? 'Đang mở…' : 'Nhắn tin cho chủ trọ'}
      </button>
      {error !== null && <p className="mt-1.5 text-xs text-danger">{error}</p>}
    </div>
  );
}
