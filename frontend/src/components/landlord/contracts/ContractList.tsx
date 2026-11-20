'use client';

import { FileText, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { contractsApi, type Contract, type ContractStatus } from '@/lib/api/contracts';
import { landlordApi, type BoardingHouseSummary } from '@/lib/api/properties';
import { daysBetween, formatDateVi, todayVN } from '@/lib/date-vn';
import { formatVnd } from '@/lib/format';
import { HouseSelect } from '../HouseSelect';
import { PageHeader } from '../LandlordShell';
import { ContractStatusBadge } from '../StatusBadge';

const STATUS_TABS: Array<{ value: ContractStatus | undefined; label: string }> = [
  { value: 'ACTIVE', label: 'Đang hiệu lực' },
  { value: 'DRAFT', label: 'Nháp' },
  { value: 'EXPIRED', label: 'Hết hạn' },
  { value: 'TERMINATED', label: 'Đã thanh lý' },
  { value: undefined, label: 'Tất cả' },
];

const EXPIRING_SOON_DAYS = 30;

export function ContractList() {
  const router = useRouter();
  const [houses, setHouses] = useState<BoardingHouseSummary[]>([]);
  const [houseId, setHouseId] = useState<number | null>(null);
  const [status, setStatus] = useState<ContractStatus | undefined>('ACTIVE');
  const [contracts, setContracts] = useState<Contract[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    landlordApi.listHouses().then(setHouses).catch(() => setHouses([]));
  }, []);

  useEffect(() => {
    setContracts(null);
    setError(null);
    contractsApi
      .list({ houseId: houseId ?? undefined, status })
      .then(setContracts)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được hợp đồng'));
  }, [houseId, status]);

  const today = todayVN();

  return (
    <>
      <PageHeader
        title="Hợp đồng"
        description="Hợp đồng đang hiệu lực là căn cứ để chốt điện nước và lập hóa đơn hàng tháng."
        actions={
          <Link
            href="/chu-tro/hop-dong/moi"
            className="flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            <Plus className="size-4" aria-hidden />
            Tạo hợp đồng
          </Link>
        }
      />

      <div className="px-5 py-6 sm:px-8">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div className="w-64">
            <HouseSelect houses={houses} value={houseId} onChange={setHouseId} allowAll />
          </div>
          <div role="tablist" aria-label="Trạng thái hợp đồng" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={status === tab.value}
                onClick={() => setStatus(tab.value)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  status === tab.value ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        {contracts === null && error === null && <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

        {contracts !== null && contracts.length === 0 && (
          <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
            <FileText className="size-6 text-ink-faint" aria-hidden />
            <p className="font-medium">Chưa có hợp đồng nào ở mục này</p>
            <p className="text-sm text-ink-soft">
              Người thuê cần có tài khoản PLtro; bạn tìm họ bằng email hoặc số điện thoại khi tạo hợp đồng.
            </p>
          </div>
        )}

        {contracts !== null && contracts.length > 0 && (
          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-surface text-left text-ink-soft">
                <tr>
                  <th className="px-4 py-3 font-medium">Hợp đồng</th>
                  <th className="px-4 py-3 font-medium">Phòng</th>
                  <th className="px-4 py-3 font-medium">Người thuê</th>
                  <th className="px-4 py-3 font-medium">Thời hạn</th>
                  <th className="px-4 py-3 text-right font-medium">Tiền thuê</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {contracts.map((contract) => {
                  const daysLeft = daysBetween(today, contract.endDate);
                  const expiringSoon = contract.status === 'ACTIVE' && daysLeft >= 0 && daysLeft <= EXPIRING_SOON_DAYS;
                  return (
                    <tr
                      key={contract.id}
                      onClick={() => router.push(`/chu-tro/hop-dong/${contract.id}`)}
                      className="cursor-pointer hover:bg-surface/60"
                    >
                      <td className="px-4 py-3">
                        <Link href={`/chu-tro/hop-dong/${contract.id}`} className="font-medium hover:underline">
                          {contract.code}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium">{contract.roomCode}</span>
                        <span className="block text-xs text-ink-soft">{contract.houseName}</span>
                      </td>
                      <td className="px-4 py-3">
                        {contract.tenant.fullName}
                        <span className="block text-xs text-ink-soft">{contract.tenant.phone ?? contract.tenant.email}</span>
                      </td>
                      <td className="tabular px-4 py-3">
                        {formatDateVi(contract.startDate)} - {formatDateVi(contract.endDate)}
                        {expiringSoon && <span className="block text-xs font-medium text-danger">Còn {daysLeft} ngày</span>}
                      </td>
                      <td className="tabular px-4 py-3 text-right font-medium">{formatVnd(contract.monthlyRent)}</td>
                      <td className="px-4 py-3">
                        <ContractStatusBadge status={contract.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
