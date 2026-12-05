import { apiFetch } from './client';

export interface PublicReview {
  id: number;
  rating: number;
  comment: string;
  tenantName: string;
  roomCode: string;
  /** 'YYYY-MM' */
  stayedFrom: string;
  createdAt: string;
  landlordReply: string | null;
  repliedAt: string | null;
}

export interface RoomReviews {
  average: number | null;
  count: number;
  /** Index 0 = 1 star. */
  distribution: [number, number, number, number, number];
  items: PublicReview[];
}

export interface TenantReview {
  id: number;
  contractId: number;
  rating: number;
  comment: string;
  landlordReply: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LandlordReview extends PublicReview {
  tenantFullName: string;
  boardingHouse: { id: number; name: string };
}

export const MIN_REVIEW_LENGTH = 10;
export const MAX_REVIEW_LENGTH = 1000;
/** Mirrors MIN_STAY_DAYS in backend reviews.service.ts. */
export const MIN_STAY_DAYS_TO_REVIEW = 7;

export const RATING_LABEL: Record<number, string> = {
  1: 'Rất tệ',
  2: 'Chưa tốt',
  3: 'Tạm ổn',
  4: 'Tốt',
  5: 'Rất tốt',
};

export function getRoomReviews(roomId: number): Promise<RoomReviews> {
  return apiFetch<RoomReviews>(`/api/rooms/${roomId}/reviews`);
}

export const tenantReviewsApi = {
  list: () => apiFetch<TenantReview[]>('/api/tenant/reviews'),
  upsert: (input: { contractId: number; rating: number; comment: string }) =>
    apiFetch<TenantReview>('/api/tenant/reviews', { method: 'PUT', json: input }),
  remove: (id: number) => apiFetch<void>(`/api/tenant/reviews/${id}`, { method: 'DELETE' }),
};

export const landlordReviewsApi = {
  list: (boardingHouseId?: number) =>
    apiFetch<LandlordReview[]>(
      boardingHouseId !== undefined ? `/api/landlord/reviews?boardingHouseId=${boardingHouseId}` : '/api/landlord/reviews',
    ),
  reply: (id: number, reply: string) =>
    apiFetch<LandlordReview>(`/api/landlord/reviews/${id}/reply`, { method: 'POST', json: { reply } }),
};
