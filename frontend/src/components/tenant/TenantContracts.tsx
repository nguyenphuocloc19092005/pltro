'use client';

import { FileText, Mail, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { ContractStatusBadge } from '@/components/landlord/StatusBadge';
import { ApiError } from '@/lib/api/client';
import { DEPOSIT_STATUS_LABEL, tenantContractsApi, type Contract, type ContractServiceSnapshot } from '@/lib/api/contracts';
import { tenantReviewsApi, type TenantReview } from '@/lib/api/reviews';
import { daysBetween, formatDateVi, todayVN } from '@/lib/date-vn';
import { IdentityReminder } from '@/components/identity/IdentityReminder';
import { formatVnd } from '@/lib/format';
import { ContractReview } from './ContractReview';

const CHARGE_LABEL: Record<ContractServiceSnapshot['chargeType'], string> = {
  METERED: 'theo chỉ số',
  PER_PERSON: 'mỗi người',
  PER_ROOM: 'mỗi phòng',
  ONE_TIME: 'một lần',
};

/** Contract length in whole months; 01/12/2026 to 30/11/2027 counts as 12. */
function monthsBetween(start: string, end: string): number {
  return Math.max(1, Math.round(daysBetween(start, end) / 30.44));
}

/** Elapsed share of the contract term, 0 to 100. */
function progressOf(contract: Contract, today: string): number {
  const total = daysBetween(contract.startDate, contract.endDate);
  if (total <= 0) return 100;
  const elapsed = daysBetween(contract.startDate, today);
  return Math.min(100, Math.max(0, (elapsed / total) * 100));
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 text-sm">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

interface ContractCardProps {
  contract: Contract;
  today: string;
  review: TenantReview | null;
  onReviewChange: (contractId: number, review: TenantReview | null) => void;
}

function ContractCard({ contract, today, review, onReviewChange }: ContractCardProps) {
  const daysLeft = daysBetween(today, contract.endDate);
  const isActive = contract.status === 'ACTIVE';
  const progress = progressOf(contract, today);

  return (
    <article className="overflow-hidden rounded-[var(--radius-card)] border border-line">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5">
        <div className="min-w-0">
          <p className="text-xs text-ink-faint">{contract.code}</p>
          <h2 className="text-lg font-semibold">
            Phòng {contract.roomCode}, {contract.houseName}
          </h2>
          <p className="mt-0.5 flex items-start gap-1 text-sm text-ink-soft">
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {contract.houseAddress}
          </p>
        </div>
        <ContractStatusBadge status={contract.status} />
      </header>

      <div className="grid gap-6 p-5 md:grid-cols-2">
        <section>
          <h3 className="text-sm font-semibold">Thời hạn</h3>
          <p className="mt-1 text-sm">
            {formatDateVi(contract.startDate)} đến {formatDateVi(contract.endDate)}
            <span className="text-ink-soft"> ({monthsBetween(contract.startDate, contract.endDate)} tháng)</span>
          </p>
          {isActive && (
            <>
              <div
                className="mt-3 h-2 overflow-hidden rounded-full bg-surface"
                role="progressbar"
                aria-valuenow={Math.round(progress)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Thời gian hợp đồng đã qua"
              >
                <div className={`h-full rounded-full ${daysLeft <= 30 ? 'bg-amber' : 'bg-brand'}`} style={{ width: `${progress}%` }} />
              </div>
              <p className={`mt-1.5 text-sm ${daysLeft <= 30 ? 'font-medium text-[#8a5d00]' : 'text-ink-soft'}`}>
                {daysLeft > 0 ? `Còn ${daysLeft} ngày` : 'Hết hạn hôm nay'}
                {daysLeft <= 30 && daysLeft >= 0 && ', liên hệ chủ trọ nếu muốn gia hạn'}
              </p>
            </>
          )}
          {contract.status === 'TERMINATED' && contract.terminatedAt !== null && (
            <p className="mt-2 text-sm text-ink-soft">
              Đã thanh lý ngày {formatDateVi(contract.terminatedAt.slice(0, 10))}
              {contract.terminationNote !== null ? `. ${contract.terminationNote}` : ''}
            </p>
          )}

          <dl className="mt-4 divide-y divide-line border-y border-line">
            <Row label="Tiền thuê mỗi tháng">{formatVnd(contract.monthlyRent)}</Row>
            <Row label="Tiền cọc">{formatVnd(contract.depositAmount)}</Row>
            <Row label="Trạng thái cọc">
              {DEPOSIT_STATUS_LABEL[contract.depositStatus]}
              {contract.depositRefunded > 0 && ` (${formatVnd(contract.depositRefunded)})`}
            </Row>
            <Row label="Số người ở">{contract.occupantCount}</Row>
            <Row label="Chỉ số điện, nước ban đầu">
              <span className="tabular">
                {contract.initElectricIndex} kWh, {contract.initWaterIndex} m³
              </span>
            </Row>
          </dl>
        </section>

        <section className="space-y-6">
          {contract.serviceSnapshot.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">Phí dịch vụ theo hợp đồng</h3>
              <ul className="mt-2 divide-y divide-line border-y border-line text-sm">
                {contract.serviceSnapshot.map((fee) => (
                  <li key={fee.serviceFeeId} className="flex justify-between gap-4 py-2.5">
                    <span>
                      {fee.name}
                      <span className="ml-2 text-xs text-ink-faint">{CHARGE_LABEL[fee.chargeType]}</span>
                    </span>
                    <span className="tabular font-medium">
                      {formatVnd(fee.unitPrice)}
                      <span className="font-normal text-ink-soft">/{fee.unit}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-xs text-ink-faint">Giá được chốt lúc ký, chủ trọ đổi giá không ảnh hưởng hợp đồng này.</p>
            </div>
          )}

          {contract.occupants.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold">Người ở cùng</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {contract.occupants.map((occupant, index) => (
                  <li key={`${occupant.fullName}-${index}`} className="flex flex-wrap justify-between gap-2">
                    <span>
                      {occupant.fullName}
                      {occupant.phone !== null && <span className="text-ink-soft">, {occupant.phone}</span>}
                    </span>
                    <span className={`text-xs ${occupant.residenceRegistered ? 'text-brand' : 'text-ink-faint'}`}>
                      {occupant.residenceRegistered ? 'Đã đăng ký tạm trú' : 'Chưa đăng ký tạm trú'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {contract.landlord !== null && (
            <div className="rounded-xl bg-surface p-4">
              <h3 className="text-sm font-semibold">Chủ trọ</h3>
              <p className="mt-1 text-sm">{contract.landlord.fullName}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {contract.landlord.phone !== null && (
                  <a href={`tel:${contract.landlord.phone}`} className="inline-flex items-center gap-1.5 text-brand hover:underline">
                    <Phone className="size-3.5" aria-hidden />
                    {contract.landlord.phone}
                  </a>
                )}
                <a href={`mailto:${contract.landlord.email}`} className="inline-flex items-center gap-1.5 text-brand hover:underline">
                  <Mail className="size-3.5" aria-hidden />
                  {contract.landlord.email}
                </a>
              </div>
            </div>
          )}
        </section>
      </div>

      {isActive && (
        <footer className="flex flex-wrap gap-2 border-t border-line px-5 py-4">
          <Link href="/toi/hoa-don" className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover">
            Xem hóa đơn
          </Link>
          <Link href="/toi/su-co" className="rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-ink">
            Báo sự cố
          </Link>
        </footer>
      )}
      <ContractReview contract={contract} review={review} today={today} onChange={onReviewChange} />
    </article>
  );
}

export function TenantContracts() {
  const [contracts, setContracts] = useState<Contract[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<TenantReview[]>([]);
  const today = todayVN();

  useEffect(() => {
    tenantContractsApi
      .list()
      .then(setContracts)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được hợp đồng'));
    tenantReviewsApi
      .list()
      .then(setReviews)
      .catch(() => setReviews([]));
  }, []);

  const reviewOf = (contractId: number): TenantReview | null =>
    reviews.find((review) => review.contractId === contractId) ?? null;
  const handleReviewChange = (contractId: number, review: TenantReview | null): void =>
    setReviews((current) => [...current.filter((item) => item.contractId !== contractId), ...(review !== null ? [review] : [])]);

  const active = (contracts ?? []).filter((contract) => contract.status === 'ACTIVE');
  const past = (contracts ?? []).filter((contract) => contract.status !== 'ACTIVE');

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Hợp đồng của tôi</h1>
      {contracts !== null && contracts.length > 0 && (
        <p className="mt-1 text-sm text-ink-soft">
          {active.length > 0 ? `${active.length} hợp đồng đang hiệu lực.` : 'Bạn không có hợp đồng nào đang hiệu lực.'}
        </p>
      )}

      <IdentityReminder className="mt-6" />
      {error !== null && <p className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {contracts === null && error === null && <div className="mt-6 h-64 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

      {contracts !== null && contracts.length === 0 && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
          <FileText className="size-6 text-ink-faint" aria-hidden />
          <p className="font-medium">Chưa có hợp đồng nào</p>
          <p className="text-sm text-ink-soft">
            Hợp đồng do chủ trọ tạo bằng email hoặc số điện thoại của bạn, và xuất hiện ở đây sau khi có hiệu lực.
          </p>
          <Link href="/tim-phong" className="mt-1 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-hover">
            Tìm phòng
          </Link>
        </div>
      )}

      {active.length > 0 && (
        <div className="mt-6 space-y-6">
          {active.map((contract) => (
            <ContractCard
              key={contract.id}
              contract={contract}
              today={today}
              review={reviewOf(contract.id)}
              onReviewChange={handleReviewChange}
            />
          ))}
        </div>
      )}

      {past.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold text-ink-soft">Hợp đồng trước đây</h2>
          <div className="space-y-6 opacity-90">
            {past.map((contract) => (
              <ContractCard
              key={contract.id}
              contract={contract}
              today={today}
              review={reviewOf(contract.id)}
              onReviewChange={handleReviewChange}
            />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
