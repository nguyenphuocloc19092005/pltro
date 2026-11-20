import { apiFetch, apiFetchBlob } from './client';

export type IncidentStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | 'REJECTED';
export type IncidentPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type IncidentScope = 'active' | 'resolved' | 'closed' | 'all';
export type LandlordIncidentAction = 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  OPEN: 'Mới báo',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Chờ xác nhận',
  CLOSED: 'Đã xong',
  REJECTED: 'Từ chối',
};

export const INCIDENT_PRIORITY_LABEL: Record<IncidentPriority, string> = {
  LOW: 'Thấp',
  MEDIUM: 'Bình thường',
  HIGH: 'Cao',
  URGENT: 'Khẩn cấp',
};

/** Shown under each option of the priority picker so tenants choose consistently. */
export const INCIDENT_PRIORITY_HINT: Record<IncidentPriority, string> = {
  LOW: 'Không ảnh hưởng sinh hoạt',
  MEDIUM: 'Bất tiện, sửa trong vài ngày',
  HIGH: 'Ảnh hưởng nhiều, cần sửa sớm',
  URGENT: 'Mất điện, rò nước, mất an toàn',
};

export const MAX_INCIDENT_IMAGES = 5;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface Incident {
  id: number;
  title: string;
  description: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  landlordResponse: string | null;
  imageCount: number;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  room: { id: number; code: string };
  boardingHouse: { id: number; name: string };
  reporter: { id: number; fullName: string; phone: string | null };
}

export interface CreateIncidentInput {
  contractId: number;
  title: string;
  description: string;
  priority: IncidentPriority;
  images: File[];
}

/** Minimal view of /api/tenant/contracts used to pick the room. */
export interface TenantContractOption {
  id: number;
  code: string;
  status: 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED';
  roomCode: string;
  houseName: string;
}

export const tenantIncidentsApi = {
  contracts: () => apiFetch<TenantContractOption[]>('/api/tenant/contracts'),
  list: () => apiFetch<Incident[]>('/api/tenant/incidents'),
  create: (input: CreateIncidentInput) => {
    const form = new FormData();
    form.set('contractId', String(input.contractId));
    form.set('title', input.title);
    form.set('description', input.description);
    form.set('priority', input.priority);
    input.images.forEach((file) => form.append('images', file));
    return apiFetch<Incident>('/api/tenant/incidents', { method: 'POST', formData: form });
  },
  review: (id: number, action: 'CONFIRM' | 'REOPEN', note?: string) =>
    apiFetch<Incident>(`/api/tenant/incidents/${id}/review`, { method: 'POST', json: { action, note } }),
};

export const landlordIncidentsApi = {
  list: (query: { boardingHouseId?: number; scope: IncidentScope }) => {
    const params = new URLSearchParams({ scope: query.scope });
    if (query.boardingHouseId !== undefined) params.set('boardingHouseId', String(query.boardingHouseId));
    return apiFetch<Incident[]>(`/api/landlord/incidents?${params.toString()}`);
  },
  summary: () => apiFetch<{ open: number; inProgress: number }>('/api/landlord/incidents/summary'),
  updateStatus: (id: number, status: LandlordIncidentAction, response?: string) =>
    apiFetch<Incident>(`/api/landlord/incidents/${id}/status`, { method: 'POST', json: { status, response } }),
};

export function incidentImage(id: number, index: number): Promise<Blob> {
  return apiFetchBlob(`/api/incidents/${id}/images/${index}`);
}

/** Checks files before upload so the user gets a clear Vietnamese message instead of a 413. */
export function validateImages(files: File[]): string | null {
  if (files.length > MAX_INCIDENT_IMAGES) {
    return `Tối đa ${MAX_INCIDENT_IMAGES} ảnh.`;
  }
  for (const file of files) {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      return `Ảnh "${file.name}" không đúng định dạng. Chỉ nhận JPG, PNG hoặc WEBP.`;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return `Ảnh "${file.name}" lớn hơn 5 MB.`;
    }
  }
  return null;
}

const relative = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' });

/** '3 giờ trước', 'hôm qua', '5 ngày trước' */
export function timeAgoVi(iso: string): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return 'vừa xong';
}
