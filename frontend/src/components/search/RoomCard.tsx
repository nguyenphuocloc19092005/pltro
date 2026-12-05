'use client';

import { Star } from 'lucide-react';
import Link from 'next/link';
import { FavoriteButton } from '@/components/room/FavoriteButton';
import { AMENITIES } from '@/lib/amenities';
import type { RoomWithDistance } from '@/lib/filter-rooms';
import { formatVnd } from '@/lib/format';

interface RoomCardProps {
  room: RoomWithDistance;
  /** Its house pin was clicked on the map. */
  isSelected: boolean;
  onHoverChange: (roomId: number | null) => void;
  registerRef: (element: HTMLElement | null) => void;
}

const MAX_AMENITIES = 3;
const NEW_LISTING_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 'Đăng hôm nay', 'Đăng 5 ngày trước', 'Đăng 3 tuần trước', 'Đăng 2 tháng trước'. */
function postedLabel(postedAt: string): string {
  const days = Math.max(0, Math.floor((Date.now() - new Date(postedAt).getTime()) / DAY_MS));
  if (days === 0) return 'Đăng hôm nay';
  if (days < 7) return `Đăng ${days} ngày trước`;
  if (days < 30) return `Đăng ${Math.floor(days / 7)} tuần trước`;
  if (days < 365) return `Đăng ${Math.floor(days / 30)} tháng trước`;
  return 'Đăng hơn 1 năm trước';
}

export function RoomCard({ room, isSelected, onHoverChange, registerRef }: RoomCardProps) {
  const visibleAmenities = room.amenities.slice(0, MAX_AMENITIES);
  const hiddenCount = room.amenities.length - visibleAmenities.length;
  const isNew = Date.now() - new Date(room.postedAt).getTime() < NEW_LISTING_DAYS * DAY_MS;

  return (
    <article
      ref={registerRef}
      onMouseEnter={() => onHoverChange(room.id)}
      onMouseLeave={() => onHoverChange(null)}
      onFocus={() => onHoverChange(room.id)}
      onBlur={() => onHoverChange(null)}
      aria-label={`Phòng ${room.code}, ${room.houseName}, ${formatVnd(room.price)} mỗi tháng`}
      className={`group relative -m-2 rounded-2xl p-2 outline-none transition-colors focus-within:ring-2 focus-within:ring-brand ${
        isSelected ? 'bg-brand-soft ring-2 ring-brand' : 'hover:bg-surface'
      }`}
    >
      <div className="relative flex aspect-[4/3] items-end overflow-hidden rounded-[var(--radius-card)] bg-surface">
        {room.imageUrl !== null ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote listing photos; switch to next/image once the image domain is fixed
          <img src={room.imageUrl} alt={`Ảnh phòng ${room.code}`} className="absolute inset-0 size-full object-cover" />
        ) : (
          <div className="flex size-full items-end justify-between gap-3 p-4">
            <span className="text-4xl font-semibold tracking-tight text-ink/15">{room.code}</span>
            <span className="text-xs text-ink-faint">Chưa có ảnh</span>
          </div>
        )}
        {isNew && (
          <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-xs font-semibold shadow-sm">
            Mới đăng
          </span>
        )}
        {/* z-10 keeps the heart above the card-wide link overlay. */}
        <FavoriteButton roomId={room.id} className="absolute right-3 top-3 z-10" />
      </div>

      <div className="mt-3 space-y-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="truncate font-semibold">
            {/* The ::after overlay makes the whole card clickable while keeping one accessible link. */}
            <Link href={`/phong/${room.id}`} className="outline-none after:absolute after:inset-0 after:rounded-2xl">
              Phòng {room.code}, {room.houseName}
            </Link>
          </h3>
          <span className="shrink-0 text-sm text-ink-soft">{room.areaM2} m²</span>
        </div>
        <p className="truncate text-sm text-ink-soft">
          {room.address}, {room.area}
        </p>
        {room.rating !== undefined && room.rating !== null && (
          <p className="text-sm text-ink-soft">
            <span
              className="inline-flex items-center gap-1 text-xs"
              aria-label={`Đánh giá ${room.rating.average} trên 5, ${room.rating.count} lượt`}
            >
              <Star className="size-3.5 fill-amber text-amber" aria-hidden />
              <span className="tabular font-semibold text-ink">{room.rating.average.toFixed(1)}</span>
              <span className="text-ink-faint">({room.rating.count} đánh giá)</span>
            </span>
          </p>
        )}

        <ul className="flex flex-wrap gap-1.5 pt-1" aria-label="Tiện ích">
          {visibleAmenities.map((amenity) => {
            const { icon: Icon, label } = AMENITIES[amenity];
            return (
              <li key={amenity} className="flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs text-ink-soft">
                <Icon className="size-3.5" aria-hidden />
                {label}
              </li>
            );
          })}
          {hiddenCount > 0 && <li className="px-1 py-1 text-xs text-ink-faint">+{hiddenCount} tiện ích</li>}
        </ul>

        <p className="flex items-baseline justify-between gap-3 pt-1">
          <span>
            <span className="tabular font-semibold">{formatVnd(room.price)}</span>
            <span className="text-sm text-ink-soft"> /tháng</span>
          </span>
          {!isNew && <span className="shrink-0 text-xs text-ink-faint">{postedLabel(room.postedAt)}</span>}
        </p>
        {(room.electricityPrice !== null || room.waterNote !== null) && (
          <p className="text-xs text-ink-faint">
            {[
              room.electricityPrice !== null ? `Điện ${formatVnd(room.electricityPrice)}/kWh` : null,
              room.waterNote !== null ? `nước ${room.waterNote}` : null,
            ]
              .filter((part): part is string => part !== null)
              .join(', ')}
          </p>
        )}
      </div>
    </article>
  );
}
