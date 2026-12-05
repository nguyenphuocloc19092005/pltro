'use client';

import { Heart } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useFavorites } from '@/lib/favorites';

interface FavoriteButtonProps {
  roomId: number;
  /** 'overlay' = round button on a photo; 'outline' = labelled button on the room page. */
  variant?: 'overlay' | 'outline';
  className?: string;
}

/** Heart toggle. Guests are sent to login and come back; landlords and admins do not see it. */
export function FavoriteButton({ roomId, variant = 'overlay', className = '' }: FavoriteButtonProps) {
  const { enabled, isGuest, isSaved, toggle } = useFavorites();
  const router = useRouter();
  const [error, setError] = useState(false);

  if (!enabled && !isGuest) {
    return null;
  }
  const saved = isSaved(roomId);

  const handleClick = (): void => {
    if (isGuest) {
      router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setError(false);
    toggle(roomId).catch(() => setError(true));
  };

  const label = saved ? 'Bỏ lưu phòng' : 'Lưu phòng';

  if (variant === 'outline') {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={saved}
        className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors ${
          saved ? 'border-danger/40 bg-danger-soft text-danger' : 'border-line hover:border-ink'
        } ${className}`}
      >
        <Heart className={`size-4 ${saved ? 'fill-current' : ''}`} aria-hidden />
        {error ? 'Lỗi, thử lại' : saved ? 'Đã lưu' : 'Lưu phòng'}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        // The card is one big link: keep the click on the heart.
        event.preventDefault();
        event.stopPropagation();
        handleClick();
      }}
      aria-pressed={saved}
      aria-label={label}
      title={error ? 'Lưu không thành công, thử lại' : label}
      className={`flex size-9 items-center justify-center rounded-full bg-white/90 shadow-sm backdrop-blur transition-transform hover:scale-105 ${className}`}
    >
      <Heart className={`size-[18px] ${saved ? 'fill-danger text-danger' : error ? 'text-danger' : 'text-ink'}`} aria-hidden />
    </button>
  );
}
