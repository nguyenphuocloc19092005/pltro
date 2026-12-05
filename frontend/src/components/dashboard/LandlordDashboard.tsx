'use client';

import { Building2, CalendarClock, FileClock, Receipt } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '@/lib/api/client';
import { getLandlordDashboard } from '@/lib/api/dashboard';
import { formatDateVi } from '@/lib/date-vn';
import { formatMonthLong, formatPercent, formatVnd } from '@/lib/format';
import { onRealtimeNotification } from '@/lib/realtime';
import type { LandlordDashboardData, RoomStatus } from '@/lib/types';
import { DashboardSidebar } from './DashboardSidebar';
import { ExportReportButton } from './ExportReportButton';
import { HouseSwitcher } from './HouseSwitcher';
import { KpiCard, Trend } from './KpiCard';
import { RevenueChart } from './RevenueChart';
import { RoomStatusChart } from './RoomStatusChart';
import { GreetingName } from './SidebarUser';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function countOf(data: LandlordDashboardData, status: RoomStatus): number {
  return data.roomStatus.find((item) => item.status === status)?.count ?? 0;
}

/** ISO (UTC) -> 'HH:mm, dd/mm' in Vietnam time. */
function formatViewingTime(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + VN_OFFSET_MS).toISOString();
  return `${shifted.slice(11, 16)}, ${formatDateVi(shifted.slice(0, 10)).slice(0, 5)}`;
}

function TodoGroup({
  icon: Icon,
  title,
  href,
  linkLabel,
  children,
}: {
  icon: typeof CalendarClock;
  title: string;
  href: string;
  linkLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-ink-soft" aria-hidden />
          {title}
        </h3>
        <Link href={href} className="text-sm font-medium text-brand hover:underline">
          {linkLabel}
        </Link>
      </div>
      {children}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 px-5 py-6 sm:px-8" aria-busy="true">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-surface xl:col-span-2" />
        <div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-surface" />
      </div>
    </div>
  );
}

function DashboardContent({ data, scopeLabel }: { data: LandlordDashboardData; scopeLabel: string }) {
  const current = data.revenue[data.revenue.length - 1];
  const previous = data.revenue[data.revenue.length - 2];
  const totalOf = (month: typeof current | undefined): number =>
    month !== undefined ? month.rent + month.electricity + month.water + month.services : 0;
  const monthTotal = totalOf(current);
  const previousTotal = totalOf(previous);
  const revenueChange = previousTotal > 0 ? ((monthTotal - previousTotal) / previousTotal) * 100 : 0;

  const totalRooms = data.roomStatus.reduce((sum, item) => sum + item.count, 0);
  const occupied = countOf(data, 'OCCUPIED');
  const available = countOf(data, 'AVAILABLE');
  const deposited = countOf(data, 'DEPOSITED');
  const occupancyRate = totalRooms > 0 ? (occupied / totalRooms) * 100 : 0;
  const hasTodos =
    data.upcomingViewings.length > 0 || data.expiringContracts.length > 0 || data.overdueInvoices.count > 0;

  return (
    <div className="space-y-6 px-5 py-6 sm:px-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={`Doanh thu ${formatMonthLong(data.currentPeriod)}`}
          value={formatVnd(monthTotal)}
          detail={
            monthTotal === 0 ? (
              'Chưa chốt điện nước tháng này'
            ) : previousTotal > 0 ? (
              <Trend value={revenueChange} suffix="so với tháng trước" />
            ) : (
              `Đã thu ${formatVnd(current?.collected ?? 0)}`
            )
          }
        >
          <p className="text-sm">
            <span className="font-medium">{data.unpaidInvoices.count} hóa đơn chưa thu</span>
            <span className="tabular text-ink-soft">, {formatVnd(data.unpaidInvoices.amount)}</span>
          </p>
        </KpiCard>

        <KpiCard
          label="Tỷ lệ lấp đầy"
          value={formatPercent(occupancyRate)}
          detail={`${occupied}/${totalRooms} phòng đang có người thuê`}
        >
          <div
            className="h-2 overflow-hidden rounded-full bg-surface"
            role="progressbar"
            aria-valuenow={Math.round(occupancyRate)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Tỷ lệ lấp đầy"
          >
            <div className="h-full rounded-full bg-brand" style={{ width: `${occupancyRate}%` }} />
          </div>
        </KpiCard>

        <KpiCard
          label="Phòng trống"
          value={String(available)}
          detail={deposited > 0 ? `${deposited} phòng khác đã có người cọc` : 'Không có phòng đang chờ cọc'}
        >
          <Link href="/chu-tro/day-tro" className="text-sm font-medium text-brand hover:underline">
            Quản lý phòng
          </Link>
        </KpiCard>

        <KpiCard
          label="Sự cố chưa xử lý"
          value={String(data.incidents.open)}
          tone={data.incidents.urgent > 0 ? 'alert' : 'default'}
          detail={
            data.incidents.urgent > 0 ? (
              <span className="font-medium text-danger">{data.incidents.urgent} sự cố khẩn cấp</span>
            ) : (
              'Không có sự cố khẩn cấp'
            )
          }
        >
          {data.incidents.open > 0 ? (
            <Link href="/chu-tro/su-co" className="text-sm font-medium text-brand hover:underline">
              {data.incidents.oldestOpenDays > 0
                ? `Sự cố lâu nhất đã chờ ${data.incidents.oldestOpenDays} ngày`
                : 'Xem sự cố'}
            </Link>
          ) : (
            <p className="text-sm text-ink-soft">Mọi thứ đều ổn</p>
          )}
        </KpiCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RevenueChart data={data.revenue} />
        </div>
        <RoomStatusChart data={data.roomStatus} scopeLabel={scopeLabel} />
      </div>

      <section className="rounded-[var(--radius-card)] border border-line bg-white p-5">
        <h2 className="font-semibold">Việc cần làm</h2>
        {!hasTodos && <p className="mt-2 text-sm text-ink-soft">Không có lịch xem phòng, hợp đồng sắp hết hạn hay hóa đơn quá hạn.</p>}
        {hasTodos && (
          <div className="mt-4 divide-y divide-line">
            {data.upcomingViewings.length > 0 && (
              <TodoGroup icon={CalendarClock} title="Lịch xem phòng trong 2 ngày tới" href="/chu-tro/lich-xem" linkLabel="Mở lịch">
                <ul className="space-y-1.5 text-sm">
                  {data.upcomingViewings.map((viewing) => (
                    <li key={viewing.id} className="flex flex-wrap items-center gap-x-3">
                      <span className="tabular w-24 font-medium">{formatViewingTime(viewing.scheduledAt)}</span>
                      <span className="flex-1">
                        {viewing.tenantName}, phòng {viewing.roomCode}
                      </span>
                      {viewing.status === 'PENDING' && <span className="text-xs font-medium text-[#8a5d00]">Chờ bạn xác nhận</span>}
                    </li>
                  ))}
                </ul>
              </TodoGroup>
            )}
            {data.expiringContracts.length > 0 && (
              <TodoGroup icon={FileClock} title="Hợp đồng sắp hết hạn" href="/chu-tro/hop-dong" linkLabel="Xem hợp đồng">
                <ul className="space-y-1.5 text-sm">
                  {data.expiringContracts.map((contract) => (
                    <li key={contract.id}>
                      <Link href={`/chu-tro/hop-dong/${contract.id}`} className="flex flex-wrap items-center gap-x-3 hover:underline">
                        <span className="w-24 font-medium">Phòng {contract.roomCode}</span>
                        <span className="flex-1">{contract.tenantName}</span>
                        <span className={`tabular text-xs ${contract.daysLeft <= 7 ? 'font-medium text-danger' : 'text-ink-soft'}`}>
                          {contract.daysLeft === 0 ? 'Hết hạn hôm nay' : `Còn ${contract.daysLeft} ngày`} ({formatDateVi(contract.endDate)})
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </TodoGroup>
            )}
            {data.overdueInvoices.count > 0 && (
              <TodoGroup icon={Receipt} title="Hóa đơn quá hạn" href="/chu-tro/hoa-don" linkLabel="Thu tiền">
                <p className="text-sm">
                  <span className="font-medium text-danger">{data.overdueInvoices.count} hóa đơn</span> quá hạn thanh toán, còn{' '}
                  <span className="tabular font-medium">{formatVnd(data.overdueInvoices.amount)}</span>.
                </p>
              </TodoGroup>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function LandlordDashboard() {
  const [houseId, setHouseId] = useState<number | null>(null);
  const [data, setData] = useState<LandlordDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    getLandlordDashboard(houseId)
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được số liệu'));
  }, [houseId]);

  useEffect(() => {
    load();
  }, [load]);

  // Payments, bookings and incidents change the numbers: refresh quietly.
  useEffect(() => onRealtimeNotification(() => load()), [load]);

  const noHouses = data !== null && data.boardingHouses.length === 0;

  return (
    <div className="flex min-h-dvh">
      <DashboardSidebar activeHref="/chu-tro/dashboard" />

      <main className="min-w-0 flex-1 bg-white">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line px-5 py-5 sm:px-8">
          <div>
            <p className="text-sm text-ink-soft">
              Xin chào, <GreetingName fallback={data?.landlordName ?? ''} />
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              {data !== null ? `Tình hình ${formatMonthLong(data.currentPeriod)}` : 'Tổng quan'}
            </h1>
          </div>
          {data !== null && !noHouses && (
            <div className="flex flex-wrap items-center gap-3">
              <HouseSwitcher houses={data.boardingHouses} value={houseId} onChange={setHouseId} />
              <ExportReportButton boardingHouseId={houseId} />
              <Link
                href="/chu-tro/chot-so"
                className="inline-block h-10 rounded-full bg-brand px-5 text-sm font-semibold leading-10 text-white transition-colors hover:bg-brand-hover"
              >
                Chốt điện nước
              </Link>
            </div>
          )}
        </header>

        {error !== null && (
          <div className="px-5 py-6 sm:px-8">
            <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>
          </div>
        )}
        {data === null && error === null && <DashboardSkeleton />}
        {noHouses && (
          <div className="px-5 py-6 sm:px-8">
            <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
              <Building2 className="size-6 text-ink-faint" aria-hidden />
              <p className="font-medium">Bạn chưa có dãy trọ nào</p>
              <p className="text-sm text-ink-soft">Tạo dãy trọ và thêm phòng để bắt đầu theo dõi doanh thu, lấp đầy và sự cố.</p>
              <Link
                href="/chu-tro/day-tro/moi"
                className="mt-1 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                Tạo dãy trọ
              </Link>
            </div>
          </div>
        )}
        {data !== null && !noHouses && (
          <DashboardContent
            data={data}
            scopeLabel={data.boardingHouses.find((house) => house.id === houseId)?.name ?? 'Tất cả dãy trọ'}
          />
        )}
      </main>
    </div>
  );
}
