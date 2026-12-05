'use client';

import { ArrowLeft, CalendarPlus, CheckCircle2, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { FormError, TextField } from '@/components/auth/form-fields';
import { Modal } from '@/components/ui/Modal';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { ApiError } from '@/lib/api/client';
import { contractsApi, DEPOSIT_STATUS_LABEL, type Contract } from '@/lib/api/contracts';
import { CHARGE_TYPE_LABEL, UTILITY_LABEL } from '@/lib/api/properties';
import { addDays, contractEndDate, daysBetween, formatDateVi, todayVN } from '@/lib/date-vn';
import { formatVnd } from '@/lib/format';
import { PageHeader } from '../LandlordShell';
import { ContractStatusBadge } from '../StatusBadge';
import { TenantIdentityPanel } from './TenantIdentityPanel';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}

function ExtendForm({ contract, onDone }: { contract: Contract; onDone: (updated: Contract) => void }) {
  const base = contract.endDate > todayVN() ? addDays(contract.endDate, 1) : todayVN();
  const [endDate, setEndDate] = useState(contractEndDate(base, 6));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      onDone(await contractsApi.extend(contract.id, endDate));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Gia hạn không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />
      <p className="text-sm text-ink-soft">Hợp đồng hiện kết thúc ngày {formatDateVi(contract.endDate)}.</p>
      <div className="flex gap-2">
        {[6, 12].map((months) => (
          <button
            key={months}
            type="button"
            onClick={() => setEndDate(contractEndDate(base, months))}
            className="rounded-full border border-line px-4 py-2 text-sm hover:border-ink"
          >
            Thêm {months} tháng
          </button>
        ))}
      </div>
      <TextField label="Ngày kết thúc mới" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
      <div className="flex justify-end border-t border-line pt-5">
        <button
          type="submit"
          disabled={submitting}
          className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line"
        >
          {submitting ? 'Đang lưu…' : 'Gia hạn'}
        </button>
      </div>
    </form>
  );
}

function TerminateForm({ contract, onDone }: { contract: Contract; onDone: (updated: Contract) => void }) {
  const [terminatedOn, setTerminatedOn] = useState(todayVN());
  const [refund, setRefund] = useState<number | null>(contract.depositAmount);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const withheld = contract.depositAmount - (refund ?? 0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if ((refund ?? 0) > contract.depositAmount) {
      setError('Số tiền hoàn lớn hơn tiền cọc');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      onDone(
        await contractsApi.terminate(contract.id, {
          terminatedOn,
          depositRefunded: refund ?? 0,
          ...(note.trim() !== '' ? { note: note.trim() } : {}),
        }),
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Thanh lý không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />
      <p className="text-sm text-ink-soft">
        Sau khi thanh lý, phòng {contract.roomCode} trở về trạng thái còn trống. Nhớ chốt điện nước kỳ cuối trước khi thanh lý.
      </p>
      <TextField label="Ngày trả phòng" type="date" value={terminatedOn} onChange={(event) => setTerminatedOn(event.target.value)} />
      <MoneyInput label={`Hoàn cọc (đã cọc ${formatVnd(contract.depositAmount)})`} value={refund} onChange={setRefund} />
      {withheld > 0 && <p className="-mt-2 text-sm text-ink-soft">Giữ lại {formatVnd(withheld)} (nợ, hư hỏng…).</p>}
      <div>
        <label htmlFor="terminate-note" className="mb-1.5 block text-sm font-medium">
          Ghi chú
        </label>
        <textarea
          id="terminate-note"
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Lý do giữ cọc, tình trạng phòng khi bàn giao…"
          className="w-full rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none hover:border-ink-faint focus:border-ink"
        />
      </div>
      <div className="flex justify-end border-t border-line pt-5">
        <button
          type="submit"
          disabled={submitting}
          className="h-11 rounded-full bg-danger px-6 text-sm font-semibold text-white hover:bg-danger/90 disabled:bg-line"
        >
          {submitting ? 'Đang xử lý…' : 'Xác nhận thanh lý'}
        </button>
      </div>
    </form>
  );
}

export function ContractDetail({ contractId }: { contractId: number }) {
  const [contract, setContract] = useState<Contract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'extend' | 'terminate' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    contractsApi
      .get(contractId)
      .then(setContract)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được hợp đồng'));
  }, [contractId]);

  if (error !== null && contract === null) {
    return <p className="m-8 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>;
  }
  if (contract === null) {
    return <div className="m-8 h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" />;
  }

  const activate = async (): Promise<void> => {
    setActivating(true);
    setError(null);
    try {
      setContract(await contractsApi.activate(contract.id));
      setNotice('Hợp đồng đã có hiệu lực. Phòng chuyển sang trạng thái đang thuê.');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Kích hoạt không thành công');
    } finally {
      setActivating(false);
    }
  };

  const finish = (updated: Contract, message: string): void => {
    setContract(updated);
    setDialog(null);
    setNotice(message);
  };

  const daysLeft = daysBetween(todayVN(), contract.endDate);
  const isRunning = contract.status === 'ACTIVE' || contract.status === 'EXPIRED';

  return (
    <>
      <PageHeader
        back={
          <Link href="/chu-tro/hop-dong" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden />
            Hợp đồng
          </Link>
        }
        title={`Hợp đồng ${contract.code}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ContractStatusBadge status={contract.status} />
            Phòng {contract.roomCode},{' '}
            <Link href={`/chu-tro/day-tro/${contract.houseId}`} className="hover:underline">
              {contract.houseName}
            </Link>
          </span>
        }
        actions={
          <>
            {contract.status === 'DRAFT' && (
              <button
                type="button"
                disabled={activating}
                onClick={() => void activate()}
                className="flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line"
              >
                <CheckCircle2 className="size-4" aria-hidden />
                {activating ? 'Đang kích hoạt…' : 'Kích hoạt hợp đồng'}
              </button>
            )}
            {isRunning && (
              <>
                <button
                  type="button"
                  onClick={() => setDialog('extend')}
                  className="flex h-10 items-center gap-2 rounded-full border border-line px-5 text-sm font-medium hover:border-ink"
                >
                  <CalendarPlus className="size-4" aria-hidden />
                  Gia hạn
                </button>
                <button
                  type="button"
                  onClick={() => setDialog('terminate')}
                  className="flex h-10 items-center gap-2 rounded-full border border-danger/40 px-5 text-sm font-medium text-danger hover:bg-danger-soft"
                >
                  <LogOut className="size-4" aria-hidden />
                  Thanh lý
                </button>
              </>
            )}
          </>
        }
      />

      <div className="max-w-5xl space-y-6 px-5 py-6 sm:px-8">
        {notice !== null && <p className="rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">{notice}</p>}
        {error !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

        <section className="rounded-[var(--radius-card)] border border-line p-5">
          <h2 className="mb-4 font-semibold">Thông tin thuê</h2>
          <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Người thuê">
              {contract.tenant.fullName}
              <span className="block text-sm font-normal text-ink-soft">{contract.tenant.phone ?? contract.tenant.email}</span>
            </Field>
            <Field label="Thời hạn">
              {formatDateVi(contract.startDate)} - {formatDateVi(contract.endDate)}
              {contract.status === 'ACTIVE' && daysLeft >= 0 && (
                <span className={`block text-sm font-normal ${daysLeft <= 30 ? 'text-danger' : 'text-ink-soft'}`}>
                  Còn {daysLeft} ngày
                </span>
              )}
            </Field>
            <Field label="Số người ở">{contract.occupantCount} người</Field>
            <Field label="Tiền thuê">{formatVnd(contract.monthlyRent)} /tháng</Field>
            <Field label="Tiền cọc">
              {formatVnd(contract.depositAmount)}
              <span className="block text-sm font-normal text-ink-soft">
                {DEPOSIT_STATUS_LABEL[contract.depositStatus]}
                {contract.depositStatus !== 'HELD' ? `: hoàn ${formatVnd(contract.depositRefunded)}` : ''}
              </span>
            </Field>
            <Field label="Chỉ số bàn giao">
              Điện {contract.initElectricIndex}, nước {contract.initWaterIndex}
            </Field>
          </dl>
          {contract.status === 'TERMINATED' && contract.terminatedAt !== null && (
            <p className="mt-5 border-t border-line pt-4 text-sm text-ink-soft">
              Đã trả phòng ngày {formatDateVi(contract.terminatedAt.slice(0, 10))}
              {contract.terminationNote !== null ? `. Ghi chú: ${contract.terminationNote}` : ''}
            </p>
          )}
        </section>

        <TenantIdentityPanel contractId={contract.id} />

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-[var(--radius-card)] border border-line p-5">
            <h2 className="mb-1 font-semibold">Bảng giá theo hợp đồng</h2>
            <p className="mb-4 text-sm text-ink-soft">Giá chốt lúc tạo hợp đồng, dùng khi tính hóa đơn.</p>
            <ul className="divide-y divide-line text-sm">
              {contract.serviceSnapshot.map((service) => (
                <li key={service.serviceFeeId} className="flex justify-between gap-4 py-2.5">
                  <span>
                    {service.name}
                    <span className="text-ink-soft">
                      , {CHARGE_TYPE_LABEL[service.chargeType].toLowerCase()}
                      {service.utilityType !== null ? ` (${UTILITY_LABEL[service.utilityType].toLowerCase()})` : ''}
                    </span>
                  </span>
                  <span className="tabular font-medium">
                    {formatVnd(service.unitPrice)}/{service.unit}
                  </span>
                </li>
              ))}
              {contract.serviceSnapshot.length === 0 && <li className="py-2.5 text-ink-soft">Không có phí dịch vụ.</li>}
            </ul>
          </section>

          <section className="rounded-[var(--radius-card)] border border-line p-5">
            <h2 className="mb-4 font-semibold">Người ở cùng</h2>
            {contract.occupants.length === 0 ? (
              <p className="text-sm text-ink-soft">Chỉ có người thuê chính.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {contract.occupants.map((occupant, index) => (
                  <li key={index} className="flex justify-between gap-4 py-2.5">
                    <span>{occupant.fullName}</span>
                    <span className="text-ink-soft">{occupant.phone ?? 'Không có SĐT'}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <Modal open={dialog === 'extend'} title="Gia hạn hợp đồng" onClose={() => setDialog(null)}>
        {dialog === 'extend' && (
          <ExtendForm contract={contract} onDone={(updated) => finish(updated, `Đã gia hạn đến ${formatDateVi(updated.endDate)}.`)} />
        )}
      </Modal>
      <Modal open={dialog === 'terminate'} title="Thanh lý hợp đồng" onClose={() => setDialog(null)}>
        {dialog === 'terminate' && (
          <TerminateForm contract={contract} onDone={(updated) => finish(updated, 'Đã thanh lý hợp đồng, phòng đã trống.')} />
        )}
      </Modal>
    </>
  );
}
