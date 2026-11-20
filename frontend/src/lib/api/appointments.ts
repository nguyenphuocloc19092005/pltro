import type { RoomListing } from '../types';
import { ApiError, apiFetch } from './client';
import type { ChargeType } from './properties';

// ---------------------------------------------------------------- room page

export interface RoomFee {
  name: string;
  chargeType: ChargeType;
  unitPrice: number;
  unit: string;
}

export interface RoomDetail extends RoomListing {
  distanceKm: number | null;
  floor: number;
  imageUrls: string[];
  isAvailable: boolean;
  houseDescription: string | null;
  houseRules: string | null;
  landlordName: string;
  landlordVerified: boolean;
  fees: RoomFee[];
  otherRooms: Array<{ id: number; code: string; price: number; areaM2: number }>;
}

export interface ViewingSlot {
  time: string;
  available: boolean;
}

export interface ViewingSlots {
  date: string;
  roomAvailable: boolean;
  slots: ViewingSlot[];
}

export function getRoomDetail(id: number): Promise<RoomDetail> {
  return apiFetch<RoomDetail>(`/api/rooms/${id}`);
}

export function getViewingSlots(roomId: number, date: string, signal?: AbortSignal): Promise<ViewingSlots> {
  return apiFetch<ViewingSlots>(`/api/rooms/${roomId}/viewing-slots?date=${date}`, { signal });
}

// ---------------------------------------------------------------- appointments

export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'RESCHEDULED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
export type AppointmentScope = 'pending' | 'upcoming' | 'past' | 'all';

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  RESCHEDULED: 'Đổi giờ',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Đã xem',
  NO_SHOW: 'Không đến',
};

export interface Appointment {
  id: number;
  scheduledAt: string;
  /** Vietnam-time date 'YYYY-MM-DD' and time 'HH:mm'. */
  date: string;
  time: string;
  durationMinutes: number;
  status: AppointmentStatus;
  source: 'WEB' | 'CHATBOT';
  tenantNote: string | null;
  landlordNote: string | null;
  cancelledReason: string | null;
  room: { id: number; code: string };
  boardingHouse: { id: number; name: string; address: string };
  tenant: { id: number; fullName: string; phone: string | null; email: string };
  landlord: { fullName: string; phone: string | null };
}

export interface CreateAppointmentInput {
  roomId: number;
  date: string;
  time: string;
  note?: string;
}

export const tenantAppointmentsApi = {
  list: () => apiFetch<Appointment[]>('/api/tenant/appointments'),
  create: (input: CreateAppointmentInput) =>
    apiFetch<Appointment>('/api/tenant/appointments', { method: 'POST', json: input }),
  cancel: (id: number, reason?: string) =>
    apiFetch<Appointment>(`/api/tenant/appointments/${id}/cancel`, { method: 'POST', json: { reason } }),
};

export const landlordAppointmentsApi = {
  list: (query: { boardingHouseId?: number; scope: AppointmentScope }) => {
    const params = new URLSearchParams({ scope: query.scope });
    if (query.boardingHouseId !== undefined) params.set('boardingHouseId', String(query.boardingHouseId));
    return apiFetch<Appointment[]>(`/api/landlord/appointments?${params.toString()}`);
  },
  confirm: (id: number, note?: string) =>
    apiFetch<Appointment>(`/api/landlord/appointments/${id}/confirm`, { method: 'POST', json: { note } }),
  reject: (id: number, reason: string) =>
    apiFetch<Appointment>(`/api/landlord/appointments/${id}/reject`, { method: 'POST', json: { reason } }),
  complete: (id: number) => apiFetch<Appointment>(`/api/landlord/appointments/${id}/complete`, { method: 'POST' }),
  noShow: (id: number) => apiFetch<Appointment>(`/api/landlord/appointments/${id}/no-show`, { method: 'POST' }),
};

/** Free times returned by the backend when the chosen slot was taken meanwhile. */
export function suggestedTimesOf(error: unknown): string[] {
  if (!(error instanceof ApiError) || typeof error.body !== 'object' || error.body === null) {
    return [];
  }
  const raw = (error.body as Record<string, unknown>)['suggestedTimes'];
  return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : [];
}

const WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function weekdayIndex(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** '2026-11-21' -> 'Thứ 7' */
export function weekdayVi(date: string): string {
  return WEEKDAYS[weekdayIndex(date)];
}

/** '2026-11-21' -> 'T7' */
export function weekdayShortVi(date: string): string {
  return WEEKDAYS_SHORT[weekdayIndex(date)];
}
