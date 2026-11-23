import { apiFetch, apiFetchBlob, ApiError } from './client';

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED';
export type ManualPaymentMethod = 'CASH' | 'BANK_TRANSFER';

export interface InvoiceListItem {
  id: number;
  code: string;
  period: string;
  issueDate: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: InvoiceStatus;
  pdfUrl: string | null;
  room: { id: number; code: string };
  boardingHouse: {
    id: number;
    name: string;
    payoutBankBin: string | null;
    payoutAccountNo: string | null;
    payoutAccountName: string | null;
  };
  tenant: { id: number; fullName: string; phone: string | null };
}

export interface InvoicePage {
  items: InvoiceListItem[];
  total: number;
  page: number;
  limit: number;
  summary: { totalAmount: number; paidAmount: number; outstandingAmount: number };
}

export interface InvoiceQuery {
  boardingHouseId?: number;
  period?: string;
  status?: InvoiceStatus;
  unpaid?: boolean;
  page?: number;
  limit?: number;
}

export const invoicesApi = {
  list: (query: InvoiceQuery) => {
    const params = new URLSearchParams();
    if (query.boardingHouseId !== undefined) params.set('boardingHouseId', String(query.boardingHouseId));
    if (query.period) params.set('period', query.period);
    if (query.status) params.set('status', query.status);
    if (query.unpaid) params.set('unpaid', 'true');
    params.set('page', String(query.page ?? 1));
    params.set('limit', String(query.limit ?? 50));
    return apiFetch<InvoicePage>(`/api/billing/invoices?${params.toString()}`);
  },
  recordPayment: (id: number, input: { amount: number; method: ManualPaymentMethod; paidOn?: string }) =>
    apiFetch<InvoiceListItem>(`/api/billing/invoices/${id}/payments`, { method: 'POST', json: input }),
  resend: (id: number) => apiFetch<void>(`/api/billing/invoices/${id}/resend`, { method: 'POST' }),
};

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  DRAFT: 'Nháp',
  ISSUED: 'Chưa thanh toán',
  PARTIALLY_PAID: 'Thanh toán một phần',
  PAID: 'Đã thanh toán',
  OVERDUE: 'Quá hạn',
  CANCELLED: 'Đã hủy',
};

/**
 * Opens an invoice PDF in a new tab. The PDF endpoint needs the Bearer token, so it is downloaded
 * as a blob first; the tab is opened synchronously so the browser does not treat it as a popup.
 */
export async function openInvoicePdf(invoiceId: number): Promise<string | null> {
  const tab = window.open('', '_blank');
  try {
    const blob = await apiFetchBlob(`/api/billing/invoices/${invoiceId}/pdf`);
    const url = URL.createObjectURL(blob);
    if (tab !== null) {
      tab.location.href = url;
    } else {
      window.location.href = url;
    }
    return null;
  } catch (caught) {
    tab?.close();
    return caught instanceof ApiError ? caught.message : 'Không mở được hóa đơn';
  }
}

// ---------------------------------------------------------------- VNPAY

export const vnpayApi = {
  status: () => apiFetch<{ enabled: boolean }>('/api/payments/vnpay/status'),
  /** Returns the signed VNPAY URL; the caller redirects the whole page to it. */
  create: (invoiceId: number) => apiFetch<{ paymentUrl: string }>(`/api/tenant/invoices/${invoiceId}/vnpay`, { method: 'POST' }),
};
