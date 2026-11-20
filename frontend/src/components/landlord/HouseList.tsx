'use client';

import { Building2, MapPin, Plus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { landlordApi, type BoardingHouseSummary } from '@/lib/api/properties';
import { formatVnd } from '@/lib/format';
import { PageHeader } from './LandlordShell';
import { ListingStatusBadge } from './StatusBadge';

export function HouseList() {
  const [houses, setHouses] = useState<BoardingHouseSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    landlordApi
      .listHouses()
      .then(setHouses)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách dãy trọ'));
  }, []);

  const addButton = (
    <Link
      href="/chu-tro/day-tro/moi"
      className="flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover"
    >
      <Plus className="size-4" aria-hidden />
      Thêm dãy trọ
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Dãy trọ & phòng"
        description={houses !== null && houses.length > 0 ? `${houses.length} dãy trọ` : undefined}
        actions={houses !== null && houses.length > 0 ? addButton : undefined}
      />

      <div className="px-5 py-6 sm:px-8">
        {error !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

        {houses === null && error === null && (
          <div className="space-y-3" aria-label="Đang tải">
            {[0, 1, 2].map((item) => (
              <div key={item} className="h-24 animate-pulse rounded-[var(--radius-card)] bg-surface" />
            ))}
          </div>
        )}

        {houses !== null && houses.length === 0 && (
          <div className="flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-dashed border-line p-8">
            <Building2 className="size-7 text-ink-faint" aria-hidden />
            <div>
              <p className="font-semibold">Thêm dãy trọ đầu tiên của bạn</p>
              <p className="mt-1 text-sm text-ink-soft">
                Nhập địa chỉ, chọn vị trí trên bản đồ, rồi thêm phòng và bảng giá điện nước.
              </p>
            </div>
            {addButton}
          </div>
        )}

        {houses !== null && houses.length > 0 && (
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
            {houses.map((house) => (
              <li key={house.id}>
                <Link
                  href={`/chu-tro/day-tro/${house.id}`}
                  className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-surface"
                >
                  <div className="min-w-0 flex-1 basis-64">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{house.name}</span>
                      <ListingStatusBadge status={house.listingStatus} />
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-ink-soft">
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                      {house.addressLine}, {house.wardName}, {house.provinceName}
                    </p>
                    {house.listingStatus === 'REJECTED' && house.rejectReason !== null && (
                      <p className="mt-1 text-sm text-danger">Lý do: {house.rejectReason}</p>
                    )}
                  </div>
                  <dl className="grid grid-cols-3 gap-6 text-sm">
                    <div>
                      <dt className="text-ink-faint">Phòng</dt>
                      <dd className="tabular font-medium">{house.rooms.total}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-faint">Còn trống</dt>
                      <dd className="tabular font-medium">{house.rooms.available}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-faint">Giá từ</dt>
                      <dd className="tabular font-medium">{house.minPrice !== null ? formatVnd(house.minPrice) : '—'}</dd>
                    </div>
                  </dl>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
