import type { Amenity } from '../types';
import { apiFetch, type UserRole } from './client';
import type { ChargeType, ListingStatus, RoomStatus, UtilityType } from './properties';

export interface AdminOverview {
  users: { tenants: number; landlords: number; admins: number; locked: number; newLast7Days: number };
  listings: { pending: number; approved: number; rejected: number };
  rooms: { total: number; available: number; occupied: number };
  activeContracts: number;
}

export interface AdminListing {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  listingStatus: ListingStatus;
  rejectReason: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  landlord: { id: number; fullName: string; email: string; phone: string | null; verified: boolean; isActive: boolean };
  roomCount: number;
  availableCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  photoCount: number;
}

export interface AdminListingDetail extends AdminListing {
  description: string | null;
  rules: string | null;
  hasPayoutAccount: boolean;
  rooms: Array<{
    id: number;
    code: string;
    floor: number;
    areaM2: number;
    basePrice: number;
    defaultDeposit: number;
    maxOccupants: number;
    status: RoomStatus;
    amenities: Amenity[];
    imageUrls: string[];
  }>;
  fees: Array<{ id: number; name: string; chargeType: ChargeType; utilityType: UtilityType | null; unitPrice: number; unit: string }>;
}

export interface AdminUser {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  signInMethod: 'password' | 'google' | 'both';
  landlordVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  activityCount: number;
}

export interface AdminUserPage {
  items: AdminUser[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminUsersQuery {
  role?: UserRole;
  status?: 'active' | 'locked';
  q?: string;
  page: number;
}

export const adminApi = {
  overview: () => apiFetch<AdminOverview>('/api/admin/overview'),

  listings: (query: { status?: ListingStatus; q?: string }) => {
    const params = new URLSearchParams();
    if (query.status !== undefined) params.set('status', query.status);
    if (query.q !== undefined && query.q !== '') params.set('q', query.q);
    return apiFetch<AdminListing[]>(`/api/admin/listings?${params.toString()}`);
  },
  listing: (id: number) => apiFetch<AdminListingDetail>(`/api/admin/listings/${id}`),
  approve: (id: number) =>
    apiFetch<AdminListingDetail>(`/api/admin/listings/${id}/review`, { method: 'POST', json: { approve: true } }),
  reject: (id: number, reason: string) =>
    apiFetch<AdminListingDetail>(`/api/admin/listings/${id}/review`, { method: 'POST', json: { approve: false, reason } }),
  takedown: (id: number, reason: string) =>
    apiFetch<AdminListingDetail>(`/api/admin/listings/${id}/takedown`, { method: 'POST', json: { reason } }),

  users: (query: AdminUsersQuery) => {
    const params = new URLSearchParams({ page: String(query.page) });
    if (query.role !== undefined) params.set('role', query.role);
    if (query.status !== undefined) params.set('status', query.status);
    if (query.q !== undefined && query.q !== '') params.set('q', query.q);
    return apiFetch<AdminUserPage>(`/api/admin/users?${params.toString()}`);
  },
  setLocked: (id: number, locked: boolean) =>
    apiFetch<AdminUser>(`/api/admin/users/${id}/${locked ? 'lock' : 'unlock'}`, { method: 'POST' }),
  setVerified: (id: number, verified: boolean) =>
    apiFetch<AdminUser>(`/api/admin/users/${id}/${verified ? 'verify' : 'unverify'}`, { method: 'POST' }),
};
