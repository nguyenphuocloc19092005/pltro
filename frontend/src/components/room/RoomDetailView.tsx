'use client';

import { ArrowLeft, BadgeCheck, MapPin, Star } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { UserMenu } from '@/components/auth/UserMenu';
import { MessageLandlordButton } from '@/components/messages/MessageLandlordButton';
import { RoomReviewsSection } from '@/components/reviews/RoomReviewsSection';
import { getRoomDetail, type RoomDetail, type RoomFee } from '@/lib/api/appointments';
import { ApiError } from '@/lib/api/client';
import { AMENITIES } from '@/lib/amenities';
import { formatVnd } from '@/lib/format';
import { BookingPanel } from './BookingPanel';
import { FavoriteButton } from './FavoriteButton';

const RoomLocationMap = dynamic(() => import('./RoomLocationMap'), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-surface" />,
});

const CHARGE_UNIT_LABEL: Record<RoomFee['chargeType'], string> = {
  METERED: 'theo chỉ số',
  PER_PERSON: 'mỗi người',
  PER_ROOM: 'mỗi phòng',
  ONE_TIME: 'một lần',
};

function Gallery({ images, code }: { images: string[]; code: string }) {
  const [active, setActive] = useState(0);
  if (images.length === 0) {
    return (
      <div className="flex aspect-[16/9] items-end justify-between rounded-[var(--radius-card)] bg-surface p-6">
        <span className="text-6xl font-semibold tracking-tight text-ink/10">{code}</span>
        <span className="text-sm text-ink-faint">Chủ trọ chưa đăng ảnh</span>
      </div>
    );
  }
  return (
    <div>
      <div className="aspect-[16/9] overflow-hidden rounded-[var(--radius-card)] bg-surface">
        {/* eslint-disable-next-line @next/next/no-img-element -- remote listing photos */}
        <img src={images[active]} alt={`Ảnh ${active + 1} phòng ${code}`} className="size-full object-cover" />
      </div>
      {images.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {images.map((url, index) => (
            <button
              key={url}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`Xem ảnh ${index + 1}`}
              aria-pressed={index === active}
              className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 ${index === active ? 'border-ink' : 'border-transparent opacity-70 hover:opacity-100'}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- remote listing photos */}
              <img src={url} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function RoomDetailView({ roomId }: { roomId: number }) {
  const [room, setRoom] = useState<RoomDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRoom(null);
    setError(null);
    getRoomDetail(roomId)
      .then(setRoom)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được thông tin phòng'));
  }, [roomId]);

  return (
    <div className="min-h-dvh">
      <header className="flex h-16 items-center gap-4 border-b border-line px-4 sm:px-6">
        <Link href="/tim-phong" className="text-xl font-bold tracking-tight text-brand">
          PLtro
        </Link>
        <Link href="/tim-phong" className="flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden />
          Tìm phòng
        </Link>
        <div className="ml-auto">
          <UserMenu />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        {error !== null && (
          <div className="rounded-[var(--radius-card)] border border-dashed border-line p-8">
            <p className="font-medium">{error}</p>
            <Link href="/tim-phong" className="mt-2 inline-block text-sm font-medium text-brand hover:underline">
              Quay lại tìm phòng khác
            </Link>
          </div>
        )}
        {room === null && error === null && (
          <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
            <div className="aspect-[16/9] animate-pulse rounded-[var(--radius-card)] bg-surface" />
            <div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-surface" />
          </div>
        )}

        {room !== null && (
          <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
            <div className="min-w-0">
              <Gallery images={room.imageUrls} code={room.code} />

              <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    Phòng {room.code}, {room.houseName}
                  </h1>
                  <p className="mt-1 flex items-start gap-1.5 text-ink-soft">
                    <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {room.address}, {room.area}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <FavoriteButton roomId={room.id} variant="outline" />
                    {room.rating !== undefined && room.rating !== null && (
                      <a href="#danh-gia" className="inline-flex items-center gap-1.5 text-sm hover:underline">
                        <Star className="size-4 fill-amber text-amber" aria-hidden />
                        <span className="tabular font-semibold">{room.rating.average.toFixed(1)}</span>
                        <span className="text-ink-soft">({room.rating.count} đánh giá)</span>
                      </a>
                    )}
                  </div>
                </div>
                <p className="text-right">
                  <span className="tabular block text-2xl font-semibold tracking-tight">{formatVnd(room.price)}</span>
                  <span className="text-sm text-ink-soft">mỗi tháng</span>
                </p>
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line sm:grid-cols-4">
                {[
                  { label: 'Diện tích', value: `${room.areaM2} m²` },
                  { label: 'Tối đa', value: `${room.maxOccupants} người` },
                  { label: 'Tầng', value: room.floor === 0 ? 'Trệt' : String(room.floor) },
                  { label: 'Tiền cọc', value: formatVnd(room.deposit) },
                ].map((item) => (
                  <div key={item.label} className="bg-white px-4 py-3">
                    <dt className="text-xs text-ink-soft">{item.label}</dt>
                    <dd className="tabular mt-0.5 font-semibold">{item.value}</dd>
                  </div>
                ))}
              </dl>

              {room.amenities.length > 0 && (
                <section className="mt-8">
                  <h2 className="text-lg font-semibold">Tiện ích</h2>
                  <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                    {room.amenities.map((amenity) => {
                      const { icon: Icon, label } = AMENITIES[amenity];
                      return (
                        <li key={amenity} className="flex items-center gap-2.5 text-sm">
                          <Icon className="size-5 text-ink-soft" aria-hidden />
                          {label}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {room.fees.length > 0 && (
                <section className="mt-8">
                  <h2 className="text-lg font-semibold">Chi phí hằng tháng</h2>
                  <table className="mt-3 w-full text-sm">
                    <tbody className="divide-y divide-line border-y border-line">
                      <tr>
                        <td className="py-2.5">Tiền phòng</td>
                        <td className="tabular py-2.5 text-right font-medium">{formatVnd(room.price)}</td>
                      </tr>
                      {room.fees.map((fee) => (
                        <tr key={fee.name}>
                          <td className="py-2.5">
                            {fee.name}
                            <span className="ml-2 text-xs text-ink-faint">{CHARGE_UNIT_LABEL[fee.chargeType]}</span>
                          </td>
                          <td className="tabular py-2.5 text-right font-medium">
                            {formatVnd(fee.unitPrice)}
                            <span className="font-normal text-ink-soft">/{fee.unit}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              {room.houseDescription !== null && room.houseDescription.trim() !== '' && (
                <section className="mt-8">
                  <h2 className="text-lg font-semibold">Giới thiệu dãy trọ</h2>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{room.houseDescription}</p>
                </section>
              )}

              {room.houseRules !== null && room.houseRules.trim() !== '' && (
                <section className="mt-8">
                  <h2 className="text-lg font-semibold">Nội quy</h2>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{room.houseRules}</p>
                </section>
              )}

              <section className="mt-8">
                <h2 className="text-lg font-semibold">Vị trí</h2>
                <div className="mt-3 h-72 overflow-hidden rounded-[var(--radius-card)] border border-line">
                  <RoomLocationMap lat={room.lat} lng={room.lng} price={room.price} />
                </div>
                <a
                  href={`https://www.openstreetmap.org/directions?to=${room.lat}%2C${room.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block text-sm font-medium text-brand hover:underline"
                >
                  Chỉ đường đến đây
                </a>
              </section>

              <RoomReviewsSection roomId={room.id} houseName={room.houseName} />

              {room.otherRooms.length > 0 && (
                <section className="mt-8">
                  <h2 className="text-lg font-semibold">Phòng trống khác ở {room.houseName}</h2>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                    {room.otherRooms.map((other) => (
                      <li key={other.id}>
                        <Link
                          href={`/phong/${other.id}`}
                          className="flex items-center justify-between rounded-xl border border-line px-4 py-3 text-sm hover:border-ink"
                        >
                          <span>
                            <span className="font-semibold">Phòng {other.code}</span>
                            <span className="ml-2 text-ink-soft">{other.areaM2} m²</span>
                          </span>
                          <span className="tabular font-medium">{formatVnd(other.price)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
              <BookingPanel roomId={room.id} roomCode={room.code} isAvailable={room.isAvailable} />
              <MessageLandlordButton roomId={room.id} />
              <p className="mt-3 flex flex-wrap items-center gap-1 px-1 text-xs text-ink-faint">
                Chủ trọ: <span className="font-medium text-ink-soft">{room.landlordName}</span>
                {room.landlordVerified && (
                  <span className="inline-flex items-center gap-0.5 font-medium text-brand">
                    <BadgeCheck className="size-3.5" aria-hidden />
                    Đã xác minh
                  </span>
                )}
                <span className="w-full">Số điện thoại hiển thị sau khi lịch hẹn được xác nhận. Bạn có thể nhắn tin hỏi trước.</span>
              </p>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
