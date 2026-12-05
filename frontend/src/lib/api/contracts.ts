import { apiFetch, apiFetchBlob } from './client';
import type { ChargeType, UtilityType } from './properties';

export type ContractStatus = 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED';
export type DepositStatus = 'HELD' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'FORFEITED';

export interface TenantSummary {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  /** Only on tenant lookup: CCCD number + both photos submitted (required for a contract). */
  identityComplete?: boolean;
}

export interface ContractServiceSnapshot {
  serviceFeeId: number;
  name: string;
  chargeType: ChargeType;
  utilityType: UtilityType | null;
  unitPrice: number;
  unit: string;
  quantity: number;
}

export interface ContractOccupant {
  fullName: string;
  phone: string | null;
  residenceRegistered: boolean;
}

export interface Contract {
  id: number;
  code: string;
  status: ContractStatus;
  roomId: number;
  roomCode: string;
  houseId: number;
  houseName: string;
  houseAddress: string;
  landlord: { fullName: string; phone: string | null; email: string } | null;
  tenant: TenantSummary;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  depositAmount: number;
  depositStatus: DepositStatus;
  depositRefunded: number;
  occupantCount: number;
  occupants: ContractOccupant[];
  serviceSnapshot: ContractServiceSnapshot[];
  initElectricIndex: number;
  initWaterIndex: number;
  signedAt: string | null;
  terminatedAt: string | null;
  terminationNote: string | null;
}

export interface CreateContractInput {
  roomId: number;
  tenantId: number;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  depositAmount: number;
  occupantCount: number;
  occupants: Array<{ fullName: string; phone?: string }>;
  initElectricIndex: number;
  initWaterIndex: number;
  activate: boolean;
}

export const contractsApi = {
  lookupTenant: (q: string) => apiFetch<TenantSummary>(`/api/landlord/tenants/lookup?q=${encodeURIComponent(q)}`),
  list: (params: { houseId?: number; status?: ContractStatus }) => {
    const query = new URLSearchParams();
    if (params.houseId !== undefined) query.set('houseId', String(params.houseId));
    if (params.status !== undefined) query.set('status', params.status);
    return apiFetch<Contract[]>(`/api/landlord/contracts?${query.toString()}`);
  },
  get: (id: number) => apiFetch<Contract>(`/api/landlord/contracts/${id}`),
  create: (input: CreateContractInput) => apiFetch<Contract>('/api/landlord/contracts', { method: 'POST', json: input }),
  activate: (id: number) => apiFetch<Contract>(`/api/landlord/contracts/${id}/activate`, { method: 'POST' }),
  extend: (id: number, endDate: string) =>
    apiFetch<Contract>(`/api/landlord/contracts/${id}/extend`, { method: 'POST', json: { endDate } }),
  terminate: (id: number, input: { terminatedOn: string; depositRefunded: number; note?: string }) =>
    apiFetch<Contract>(`/api/landlord/contracts/${id}/terminate`, { method: 'POST', json: input }),
};

export const tenantContractsApi = {
  list: () => apiFetch<Contract[]>('/api/tenant/contracts'),
};

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  DRAFT: 'Nháp',
  ACTIVE: 'Đang hiệu lực',
  EXPIRED: 'Hết hạn',
  TERMINATED: 'Đã thanh lý',
};

export const DEPOSIT_STATUS_LABEL: Record<DepositStatus, string> = {
  HELD: 'Đang giữ cọc',
  REFUNDED: 'Đã hoàn đủ cọc',
  PARTIALLY_REFUNDED: 'Hoàn một phần cọc',
  FORFEITED: 'Không hoàn cọc',
};

// ---------------------------------------------------------------- billing

export interface MeterDraft {
  utilityType: UtilityType;
  oldIndex: number;
  closedNewIndex: number | null;
}

export interface ClosingDraftRow {
  contractId: number;
  roomId: number;
  roomCode: string;
  tenantId: number;
  tenantName: string;
  occupantCount: number;
  meters: MeterDraft[];
  invoiceIssued: boolean;
}

export interface MeterInput {
  newIndex: number;
  isMeterReplaced?: boolean;
  replacedFinalIndex?: number;
}

export interface ClosePeriodInput {
  period: string;
  readings: Array<{ roomId: number; electricity?: MeterInput; water?: MeterInput }>;
}

export interface ClosePeriodResult {
  period: string;
  invoiceCount: number;
  totalAmount: number;
  invoices: Array<{ id: number; code: string; roomId: number; roomCode: string; totalAmount: number }>;
}

/** 422 body of close-period: one entry per invalid field. */
export interface ClosingRowError {
  roomId: number;
  roomCode: string | null;
  field: string;
  message: string;
}

export const billingApi = {
  getClosingDraft: (houseId: number, period: string) =>
    apiFetch<ClosingDraftRow[]>(`/api/billing/boarding-houses/${houseId}/closing-draft?period=${period}`),
  closePeriod: (houseId: number, input: ClosePeriodInput) =>
    apiFetch<ClosePeriodResult>(`/api/billing/boarding-houses/${houseId}/close-period`, { method: 'POST', json: input }),
  invoicePdf: (invoiceId: number) => apiFetchBlob(`/api/billing/invoices/${invoiceId}/pdf`),
};

export function parseClosingErrors(body: unknown): ClosingRowError[] {
  if (typeof body !== 'object' || body === null) {
    return [];
  }
  const errors = (body as Record<string, unknown>)['errors'];
  if (!Array.isArray(errors)) {
    return [];
  }
  return errors.filter(
    (item): item is ClosingRowError =>
      typeof item === 'object' && item !== null && typeof (item as Record<string, unknown>)['message'] === 'string',
  );
}
