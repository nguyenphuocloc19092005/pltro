'use client';

import { CircleCheck, CircleX, CreditCard, FileText, Receipt } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { InvoiceStatusBadge } from '@/components/landlord/StatusBadge';
import { ApiError } from '@/lib/api/client';
import { invoicesApi, openInvoicePdf, vnpayApi, type InvoiceListItem } from '@/lib/api/invoices';
import { formatDateVi } from '@/lib/date-vn';
import { formatMonthLong, formatVnd } from '@/lib/format';
import { VN_BANKS } from '@/lib/vn-locations';

type PaymentResult = { kind: 'success' } | { kind: 'failed'; message: string } | { kind: 'invalid' };

/** Reads ?vnpay=... set by the backend after VNPAY redirects back. */
function readPaymentResult(params: URLSearchParams): PaymentResult | null {
  switch (params.get('vnpay')) {
    case 'success':
      return { kind: 'success' };
    case 'failed':
      return { kind: 'failed', message: params.get('message') ?? 'Thanh toán không thành công' };
    case 'invalid':
      return { kind: 'invalid' };
    default:
      return null;
  }
}

export function TenantInvoices() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [invoices, setInvoices] = useState<InvoiceListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [vnpayEnabled, setVnpayEnabled] = useState(false);
  const [payingId, setPayingId] = useState<number | null>(null);
  const [result] = useState<PaymentResult | null>(() => readPaymentResult(new URLSearchParams(searchParams.toString())));

  useEffect(() => {
    invoicesApi
      .list({ limit: 100 })
      .then((page) => setInvoices(page.items))
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được hóa đơn'));
    vnpayApi
      .status()
      .then((status) => setVnpayEnabled(status.enabled))
      .catch(() => setVnpayEnabled(false));
  }, []);

  // Remove ?vnpay=... so a reload does not show the banner again.
  useEffect(() => {
    if (searchParams.get('vnpay') !== null) {
      router.replace(pathname);
    }
  }, [searchParams, router, pathname]);

  const payWithVnpay = async (invoiceId: number): Promise<void> => {
    setPayingId(invoiceId);
    setPdfError(null);
    try {
      const { paymentUrl } = await vnpayApi.create(invoiceId);
      window.location.href = paymentUrl;
    } catch (caught) {
      setPdfError(caught instanceof ApiError ? caught.message : 'Không tạo được giao dịch VNPay');
      setPayingId(null);
    }
  };

  const showPdf = async (id: number): Promise<void> => {
    setPdfError(await openInvoicePdf(id));
  };

  const unpaid = (invoices ?? []).filter((invoice) => invoice.status !== 'PAID' && invoice.status !== 'CANCELLED');
  const outstanding = unpaid.reduce((sum, invoice) => sum + invoice.totalAmount - invoice.paidAmount, 0);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Hóa đơn của tôi</h1>
      {invoices !== null && (
        <p className="mt-1 text-sm text-ink-soft">
          {unpaid.length > 0 ? (
            <>
              Còn <span className="font-semibold text-danger">{formatVnd(outstanding)}</span> chưa thanh toán ở {unpaid.length} hóa đơn.
            </>
          ) : (
            'Bạn đã thanh toán đủ tất cả hóa đơn.'
          )}
        </p>
      )}

      {result?.kind === 'success' && (
        <p className="mt-6 flex items-center gap-2 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">
          <CircleCheck className="size-4 shrink-0" aria-hidden />
          Thanh toán VNPay thành công. Hóa đơn đã được cập nhật và chủ trọ đã nhận thông báo.
        </p>
      )}
      {result?.kind === 'failed' && (
        <p className="mt-6 flex items-center gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          <CircleX className="size-4 shrink-0" aria-hidden />
          {result.message}. Bạn chưa bị trừ tiền, có thể thử lại.
        </p>
      )}
      {result?.kind === 'invalid' && (
        <p className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          Không xác nhận được kết quả từ VNPay. Nếu tài khoản đã bị trừ tiền, hãy báo chủ trọ kèm mã giao dịch.
        </p>
      )}
      {error !== null && <p className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {pdfError !== null && <p className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{pdfError}</p>}
      {invoices === null && error === null && <div className="mt-6 h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

      {invoices !== null && invoices.length === 0 && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
          <Receipt className="size-6 text-ink-faint" aria-hidden />
          <p className="font-medium">Chưa có hóa đơn nào</p>
          <p className="text-sm text-ink-soft">Hóa đơn xuất hiện sau khi chủ trọ chốt điện nước mỗi tháng.</p>
        </div>
      )}

      <ul className="mt-6 space-y-4">
        {(invoices ?? []).map((invoice) => {
          const remaining = invoice.totalAmount - invoice.paidAmount;
          const house = invoice.boardingHouse;
          const bankName = VN_BANKS.find((bank) => bank.bin === house.payoutBankBin)?.name ?? null;
          const needsPayment = remaining > 0 && invoice.status !== 'CANCELLED';
          return (
            <li key={invoice.id} className="rounded-[var(--radius-card)] border border-line p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">Tiền phòng {formatMonthLong(invoice.period)}</p>
                  <p className="text-sm text-ink-soft">
                    Phòng {invoice.room.code}, {house.name}
                  </p>
                </div>
                <InvoiceStatusBadge status={invoice.status} />
              </div>

              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="tabular text-2xl font-semibold tracking-tight">{formatVnd(invoice.totalAmount)}</p>
                  <p className={`text-sm ${invoice.status === 'OVERDUE' ? 'font-medium text-danger' : 'text-ink-soft'}`}>
                    {needsPayment
                      ? `Còn ${formatVnd(remaining)}, hạn ${formatDateVi(invoice.dueDate)}`
                      : 'Đã thanh toán đủ'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void showPdf(invoice.id)}
                    className="flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-ink"
                  >
                    <FileText className="size-4" aria-hidden />
                    Xem hóa đơn và mã QR
                  </button>
                  {needsPayment && vnpayEnabled && (
                    <button
                      type="button"
                      disabled={payingId !== null}
                      onClick={() => void payWithVnpay(invoice.id)}
                      className="flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                    >
                      <CreditCard className="size-4" aria-hidden />
                      {payingId === invoice.id ? 'Đang chuyển sang VNPay…' : `Thanh toán ${formatVnd(remaining)} qua VNPay`}
                    </button>
                  )}
                </div>
              </div>

              {needsPayment && house.payoutAccountNo !== null && (
                <dl className="mt-4 grid gap-x-6 gap-y-1 rounded-xl bg-surface px-4 py-3 text-sm sm:grid-cols-2">
                  <div className="flex gap-2">
                    <dt className="text-ink-soft">Ngân hàng</dt>
                    <dd className="font-medium">{bankName ?? house.payoutBankBin}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-ink-soft">Số tài khoản</dt>
                    <dd className="tabular font-medium">{house.payoutAccountNo}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-ink-soft">Chủ tài khoản</dt>
                    <dd className="font-medium">{house.payoutAccountName}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-ink-soft">Nội dung</dt>
                    <dd className="font-medium">{invoice.code}</dd>
                  </div>
                </dl>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
