'use client';

import { Banknote, FileText, Receipt, Send } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FormError, TextField } from '@/components/auth/form-fields';
import { Modal } from '@/components/ui/Modal';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { ApiError } from '@/lib/api/client';
import {
  invoicesApi,
  openInvoicePdf,
  type InvoiceListItem,
  type InvoicePage,
  type InvoiceQuery,
  type ManualPaymentMethod,
} from '@/lib/api/invoices';
import { landlordApi, type BoardingHouseSummary } from '@/lib/api/properties';
import { formatDateVi, todayVN } from '@/lib/date-vn';
import { formatMonthLong, formatVnd } from '@/lib/format';
import { HouseSelect } from '../HouseSelect';
import { PageHeader } from '../LandlordShell';
import { InvoiceStatusBadge } from '../StatusBadge';

type Tab = 'unpaid' | 'overdue' | 'paid' | 'all';

const TABS: Array<{ id: Tab; label: string; query: Pick<InvoiceQuery, 'status' | 'unpaid'> }> = [
  { id: 'unpaid', label: 'Chưa thu', query: { unpaid: true } },
  { id: 'overdue', label: 'Quá hạn', query: { status: 'OVERDUE' } },
  { id: 'paid', label: 'Đã thu', query: { status: 'PAID' } },
  { id: 'all', label: 'Tất cả', query: {} },
];

function PaymentForm({ invoice, onDone }: { invoice: InvoiceListItem; onDone: () => void }) {
  const outstanding = invoice.totalAmount - invoice.paidAmount;
  const [amount, setAmount] = useState<number | null>(outstanding);
  const [method, setMethod] = useState<ManualPaymentMethod>('BANK_TRANSFER');
  const [paidOn, setPaidOn] = useState(todayVN());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (amount === null || amount <= 0 || amount > outstanding) {
      setError(`Số tiền từ 1 đến ${formatVnd(outstanding)}`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await invoicesApi.recordPayment(invoice.id, { amount, method, paidOn });
      onDone();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Ghi nhận không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />
      <div className="rounded-xl bg-surface px-4 py-3 text-sm">
        <p>
          Phòng <span className="font-semibold">{invoice.room.code}</span>, {invoice.tenant.fullName}, {formatMonthLong(invoice.period)}
        </p>
        <p className="mt-1 text-ink-soft">
          Tổng {formatVnd(invoice.totalAmount)}, đã thu {formatVnd(invoice.paidAmount)},{' '}
          <span className="font-medium text-ink">còn {formatVnd(outstanding)}</span>
        </p>
      </div>
      <MoneyInput label="Số tiền nhận" value={amount} onChange={setAmount} />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Hình thức</legend>
        <div className="flex gap-2">
          {(
            [
              ['BANK_TRANSFER', 'Chuyển khoản'],
              ['CASH', 'Tiền mặt'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={method === value}
              onClick={() => setMethod(value)}
              className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                method === value ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-line hover:border-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <TextField label="Ngày nhận tiền" type="date" max={todayVN()} value={paidOn} onChange={(event) => setPaidOn(event.target.value)} />
      <div className="flex justify-end border-t border-line pt-5">
        <button
          type="submit"
          disabled={submitting}
          className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line"
        >
          {submitting ? 'Đang lưu…' : amount === outstanding ? 'Xác nhận đã thu đủ' : 'Ghi nhận thu một phần'}
        </button>
      </div>
    </form>
  );
}

export function InvoiceList() {
  const [houses, setHouses] = useState<BoardingHouseSummary[]>([]);
  const [houseId, setHouseId] = useState<number | null>(null);
  const [period, setPeriod] = useState('');
  const [tab, setTab] = useState<Tab>('unpaid');
  const [page, setPage] = useState<InvoicePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState<InvoiceListItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    landlordApi.listHouses().then(setHouses).catch(() => setHouses([]));
  }, []);

  const load = useCallback(() => {
    setError(null);
    const tabQuery = TABS.find((item) => item.id === tab)?.query ?? {};
    invoicesApi
      .list({ ...tabQuery, boardingHouseId: houseId ?? undefined, period: period || undefined, limit: 100 })
      .then(setPage)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được hóa đơn'));
  }, [houseId, period, tab]);

  useEffect(() => {
    setPage(null);
    load();
  }, [load]);

  const showPdf = async (invoiceId: number): Promise<void> => {
    const message = await openInvoicePdf(invoiceId);
    if (message !== null) setNotice(message);
  };

  const resend = async (invoiceId: number): Promise<void> => {
    try {
      await invoicesApi.resend(invoiceId);
      setNotice('Đang tạo lại PDF và gửi lại thông báo cho người thuê.');
    } catch (caught) {
      setNotice(caught instanceof ApiError ? caught.message : 'Gửi lại không thành công');
    }
  };

  return (
    <>
      <PageHeader title="Hóa đơn" description="Theo dõi tiền phòng, điện nước đã thu và còn phải thu." />

      <div className="px-5 py-6 sm:px-8">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div className="w-64">
            <HouseSelect houses={houses} value={houseId} onChange={setHouseId} allowAll />
          </div>
          <div>
            <label htmlFor="invoice-period" className="mb-1.5 block text-sm font-medium">
              Kỳ
            </label>
            <input
              id="invoice-period"
              type="month"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="h-11 rounded-lg border border-line px-3 text-sm outline-none hover:border-ink-faint focus:border-ink"
            />
          </div>
          <div role="tablist" aria-label="Trạng thái hóa đơn" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  tab === item.id ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {page !== null && (
          <dl className="mb-5 grid gap-4 sm:grid-cols-3">
            {[
              ['Tổng tiền hóa đơn', page.summary.totalAmount, ''],
              ['Đã thu', page.summary.paidAmount, 'text-brand'],
              ['Còn phải thu', page.summary.outstandingAmount, page.summary.outstandingAmount > 0 ? 'text-danger' : ''],
            ].map(([label, value, tone]) => (
              <div key={String(label)} className="rounded-[var(--radius-card)] border border-line px-5 py-4">
                <dt className="text-sm text-ink-soft">{label}</dt>
                <dd className={`tabular mt-1 text-xl font-semibold ${String(tone)}`}>{formatVnd(Number(value))}</dd>
              </div>
            ))}
          </dl>
        )}

        {notice !== null && <p className="mb-4 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">{notice}</p>}
        {error !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        {page === null && error === null && <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

        {page !== null && page.items.length === 0 && (
          <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
            <Receipt className="size-6 text-ink-faint" aria-hidden />
            <p className="font-medium">Không có hóa đơn nào ở mục này</p>
            <p className="text-sm text-ink-soft">Hóa đơn được tạo khi bạn chốt điện nước hàng tháng.</p>
          </div>
        )}

        {page !== null && page.items.length > 0 && (
          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="bg-surface text-left text-ink-soft">
                <tr>
                  <th className="px-4 py-3 font-medium">Phòng</th>
                  <th className="px-4 py-3 font-medium">Người thuê</th>
                  <th className="px-4 py-3 font-medium">Kỳ</th>
                  <th className="px-4 py-3 font-medium">Hạn</th>
                  <th className="px-4 py-3 text-right font-medium">Tổng</th>
                  <th className="px-4 py-3 text-right font-medium">Còn lại</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {page.items.map((invoice) => {
                  const outstanding = invoice.totalAmount - invoice.paidAmount;
                  const payable = invoice.status === 'ISSUED' || invoice.status === 'PARTIALLY_PAID' || invoice.status === 'OVERDUE';
                  return (
                    <tr key={invoice.id} className="hover:bg-surface/60">
                      <td className="px-4 py-3">
                        <span className="font-semibold">{invoice.room.code}</span>
                        <span className="block text-xs text-ink-soft">{invoice.boardingHouse.name}</span>
                      </td>
                      <td className="px-4 py-3">
                        {invoice.tenant.fullName}
                        {invoice.tenant.phone !== null && <span className="block text-xs text-ink-soft">{invoice.tenant.phone}</span>}
                      </td>
                      <td className="px-4 py-3">
                        {formatMonthLong(invoice.period)}
                        <span className="block text-xs text-ink-faint">{invoice.code}</span>
                      </td>
                      <td className={`tabular px-4 py-3 ${invoice.status === 'OVERDUE' ? 'font-medium text-danger' : ''}`}>
                        {formatDateVi(invoice.dueDate)}
                      </td>
                      <td className="tabular px-4 py-3 text-right font-medium">{formatVnd(invoice.totalAmount)}</td>
                      <td className={`tabular px-4 py-3 text-right ${outstanding > 0 ? 'font-medium' : 'text-ink-faint'}`}>
                        {formatVnd(outstanding)}
                      </td>
                      <td className="px-4 py-3">
                        <InvoiceStatusBadge status={invoice.status} />
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center justify-end gap-1">
                          {payable && (
                            <button
                              type="button"
                              onClick={() => setPaying(invoice)}
                              className="mr-1 flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                            >
                              <Banknote className="size-4" aria-hidden />
                              Đã thu
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void showPdf(invoice.id)}
                            className="rounded-md p-2 text-ink-soft hover:bg-white hover:text-ink"
                            aria-label={`Xem PDF hóa đơn ${invoice.code}`}
                            title="Xem PDF"
                          >
                            <FileText className="size-4" />
                          </button>
                          {payable && (
                            <button
                              type="button"
                              onClick={() => void resend(invoice.id)}
                              className="rounded-md p-2 text-ink-soft hover:bg-white hover:text-ink"
                              aria-label={`Gửi lại hóa đơn ${invoice.code}`}
                              title="Gửi lại cho người thuê"
                            >
                              <Send className="size-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={paying !== null} title="Ghi nhận thu tiền" onClose={() => setPaying(null)}>
        {paying !== null && (
          <PaymentForm
            key={paying.id}
            invoice={paying}
            onDone={() => {
              setPaying(null);
              setNotice('Đã ghi nhận thanh toán và báo cho người thuê.');
              load();
            }}
          />
        )}
      </Modal>
    </>
  );
}
