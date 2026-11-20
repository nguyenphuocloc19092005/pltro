'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/landlord/LandlordShell';
import { adminApi, type AdminOverview } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import { formatPercent } from '@/lib/format';

function Stat({ label, value, detail }: { label: string; value: number | string; detail?: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line px-5 py-4">
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="tabular mt-1 text-2xl font-semibold tracking-tight">{value}</dd>
      {detail !== undefined && <dd className="mt-0.5 text-sm text-ink-soft">{detail}</dd>}
    </div>
  );
}

export function AdminOverviewView() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi
      .overview()
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được số liệu'));
  }, []);

  const occupancy = data !== null && data.rooms.total > 0 ? (data.rooms.occupied / data.rooms.total) * 100 : 0;

  return (
    <>
      <PageHeader title="Tổng quan hệ thống" description="Người dùng, tin đăng và phòng trên toàn bộ PLtro." />
      <div className="space-y-6 px-5 py-6 sm:px-8">
        {error !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        {data === null && error === null && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

        {data !== null && (
          <>
            {data.listings.pending > 0 && (
              <Link
                href="/quan-tri/tin-dang"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-amber/40 bg-amber/10 px-5 py-4 hover:border-amber"
              >
                <span>
                  <span className="font-semibold">{data.listings.pending} tin đăng</span> đang chờ bạn duyệt
                </span>
                <span className="text-sm font-semibold text-ink">Duyệt ngay</span>
              </Link>
            )}

            <section>
              <h2 className="mb-3 text-sm font-semibold text-ink-soft">Người dùng</h2>
              <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Stat label="Người thuê" value={data.users.tenants} />
                <Stat label="Chủ trọ" value={data.users.landlords} />
                <Stat label="Đăng ký 7 ngày qua" value={data.users.newLast7Days} />
                <Stat label="Tài khoản bị khóa" value={data.users.locked} />
              </dl>
            </section>

            <section>
              <h2 className="mb-3 text-sm font-semibold text-ink-soft">Tin đăng và phòng</h2>
              <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Stat label="Dãy trọ đang hiển thị" value={data.listings.approved} detail={`${data.listings.rejected} tin bị từ chối`} />
                <Stat label="Tổng số phòng" value={data.rooms.total} detail={`${data.rooms.available} phòng còn trống`} />
                <Stat label="Tỷ lệ lấp đầy" value={formatPercent(occupancy)} detail={`${data.rooms.occupied} phòng đang thuê`} />
                <Stat label="Hợp đồng hiệu lực" value={data.activeContracts} />
              </dl>
            </section>
          </>
        )}
      </div>
    </>
  );
}
