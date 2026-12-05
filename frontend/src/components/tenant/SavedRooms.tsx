'use client';

import { Heart, Star } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { favoritesApi, type SavedRoom } from '@/lib/api/favorites';
import { useFavorites } from '@/lib/favorites';
import { formatVnd } from '@/lib/format';

/** /toi/da-luu — rooms the tenant saved with the heart button. */
export function SavedRooms() {
  const { toggle } = useFavorites();
  const [rooms, setRooms] = useState<SavedRoom[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);

  useEffect(() => {
    favoritesApi
      .list()
      .then(setRooms)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách phòng đã lưu'));
  }, []);

  const remove = async (roomId: number): Promise<void> => {
    setRemoving(roomId);
    try {
      await toggle(roomId);
      setRooms((current) => (current ?? []).filter((room) => room.id !== roomId));
    } catch {
      setError('Bỏ lưu không thành công, thử lại');
    } finally {
      setRemoving(null);
    }
  };

  const available = (rooms ?? []).filter((room) => room.isAvailable).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Phòng đã lưu</h1>
      {rooms !== null && rooms.length > 0 && (
        <p className="mt-1 text-sm text-ink-soft">
          {rooms.length} phòng, {available} phòng còn trống.
        </p>
      )}

      {error !== null && <p className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {rooms === null && error === null && (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="aspect-[4/3] animate-pulse rounded-[var(--radius-card)] bg-surface" />
          ))}
        </div>
      )}

      {rooms !== null && rooms.length === 0 && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
          <Heart className="size-6 text-ink-faint" aria-hidden />
          <p className="font-medium">Chưa lưu phòng nào</p>
          <p className="text-sm text-ink-soft">Bấm hình trái tim trên ảnh phòng để lưu lại và so sánh sau.</p>
          <Link href="/tim-phong" className="mt-1 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-hover">
            Tìm phòng
          </Link>
        </div>
      )}

      {rooms !== null && rooms.length > 0 && (
        <ul className="mt-6 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => (
            <li key={room.id} className="group relative">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] bg-surface">
                {room.imageUrl !== null ? (
                  // eslint-disable-next-line @next/next/no-img-element -- remote listing photos
                  <img
                    src={room.imageUrl}
                    alt={`Ảnh phòng ${room.code}`}
                    className={`size-full object-cover ${room.isAvailable ? '' : 'grayscale'}`}
                  />
                ) : (
                  <div className="flex size-full items-end p-4 text-4xl font-semibold tracking-tight text-ink/15">{room.code}</div>
                )}
                {!room.isAvailable && (
                  <span className="absolute left-3 top-3 rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-white">
                    Đã có người thuê
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void remove(room.id)}
                  disabled={removing === room.id}
                  aria-label={`Bỏ lưu phòng ${room.code}`}
                  className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-white/90 shadow-sm hover:scale-105 disabled:opacity-60"
                >
                  <Heart className="size-[18px] fill-danger text-danger" aria-hidden />
                </button>
              </div>
              <div className="mt-3 space-y-1">
                <h2 className="truncate font-semibold">
                  <Link href={`/phong/${room.id}`} className="after:absolute after:inset-0">
                    Phòng {room.code}, {room.houseName}
                  </Link>
                </h2>
                <p className="truncate text-sm text-ink-soft">
                  {room.address}, {room.area}
                </p>
                <p className="flex items-baseline justify-between gap-3">
                  <span>
                    <span className="tabular font-semibold">{formatVnd(room.price)}</span>
                    <span className="text-sm text-ink-soft"> /tháng, {room.areaM2} m²</span>
                  </span>
                  {room.rating !== undefined && room.rating !== null && (
                    <span className="flex shrink-0 items-center gap-1 text-xs">
                      <Star className="size-3.5 fill-amber text-amber" aria-hidden />
                      <span className="tabular font-semibold">{room.rating.average.toFixed(1)}</span>
                      <span className="text-ink-faint">({room.rating.count})</span>
                    </span>
                  )}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
