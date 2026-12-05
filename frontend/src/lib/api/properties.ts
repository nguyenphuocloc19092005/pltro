import type { Amenity, RoomListing } from '../types';
import { apiFetch } from './client';

export type ListingStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN';
export type RoomStatus = 'AVAILABLE' | 'DEPOSITED' | 'OCCUPIED' | 'MAINTENANCE';
export type ChargeType = 'METERED' | 'PER_PERSON' | 'PER_ROOM' | 'ONE_TIME';
export type UtilityType = 'ELECTRICITY' | 'WATER';

export interface RoomCounts {
  total: number;
  available: number;
  deposited: number;
  occupied: number;
  maintenance: number;
}

export interface BoardingHouseSummary {
  id: number;
  name: string;
  addressLine: string;
  wardName: string;
  provinceName: string;
  listingStatus: ListingStatus;
  rejectReason: string | null;
  rooms: RoomCounts;
  minPrice: number | null;
  createdAt: string;
}

export interface BoardingHouse {
  id: number;
  name: string;
  description: string | null;
  addressLine: string;
  wardName: string;
  provinceName: string;
  latitude: number;
  longitude: number;
  billingDay: number;
  paymentDueDays: number;
  rules: string | null;
  payoutBankBin: string | null;
  payoutAccountNo: string | null;
  payoutAccountName: string | null;
  listingStatus: ListingStatus;
  rejectReason: string | null;
}

export interface ServiceFee {
  id: number;
  name: string;
  chargeType: ChargeType;
  utilityType: UtilityType | null;
  unitPrice: number;
  unit: string;
  isActive: boolean;
}

export interface Room {
  id: number;
  code: string;
  floor: number;
  areaM2: number;
  basePrice: number;
  defaultDeposit: number;
  maxOccupants: number;
  amenities: Amenity[];
  imageUrls: string[];
  status: RoomStatus;
}

export interface BoardingHouseDetail {
  house: BoardingHouse;
  serviceFees: ServiceFee[];
  rooms: Room[];
}

export type BoardingHouseInput = Omit<BoardingHouse, 'id' | 'listingStatus' | 'rejectReason'>;
export type ServiceFeeInput = Omit<ServiceFee, 'id'>;
export type RoomInput = Omit<Room, 'id' | 'status'> & { status?: 'AVAILABLE' | 'MAINTENANCE' };

const base = '/api/landlord';

export const landlordApi = {
  listHouses: () => apiFetch<BoardingHouseSummary[]>(`${base}/boarding-houses`),
  getHouse: (id: number) => apiFetch<BoardingHouseDetail>(`${base}/boarding-houses/${id}`),
  createHouse: (input: BoardingHouseInput) =>
    apiFetch<BoardingHouse>(`${base}/boarding-houses`, { method: 'POST', json: input }),
  updateHouse: (id: number, input: Partial<BoardingHouseInput>) =>
    apiFetch<BoardingHouse>(`${base}/boarding-houses/${id}`, { method: 'PATCH', json: input }),
  deleteHouse: (id: number) => apiFetch<void>(`${base}/boarding-houses/${id}`, { method: 'DELETE' }),
  submitListing: (id: number) => apiFetch<BoardingHouse>(`${base}/boarding-houses/${id}/submit`, { method: 'POST' }),
  hideListing: (id: number) => apiFetch<BoardingHouse>(`${base}/boarding-houses/${id}/hide`, { method: 'POST' }),

  createFee: (houseId: number, input: ServiceFeeInput) =>
    apiFetch<ServiceFee>(`${base}/boarding-houses/${houseId}/service-fees`, { method: 'POST', json: input }),
  updateFee: (feeId: number, input: Partial<ServiceFeeInput>) =>
    apiFetch<ServiceFee>(`${base}/service-fees/${feeId}`, { method: 'PATCH', json: input }),
  deleteFee: (feeId: number) => apiFetch<void>(`${base}/service-fees/${feeId}`, { method: 'DELETE' }),

  createRoom: (houseId: number, input: RoomInput) =>
    apiFetch<Room>(`${base}/boarding-houses/${houseId}/rooms`, { method: 'POST', json: input }),
  updateRoom: (roomId: number, input: Partial<RoomInput>) =>
    apiFetch<Room>(`${base}/rooms/${roomId}`, { method: 'PATCH', json: input }),
  deleteRoom: (roomId: number) => apiFetch<void>(`${base}/rooms/${roomId}`, { method: 'DELETE' }),

  /** Uploads photos and returns their public URLs, to be stored in Room.imageUrls. */
  uploadRoomPhotos: (files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append('photos', file));
    return apiFetch<{ urls: string[] }>(`${base}/room-photos`, { method: 'POST', formData: form });
  },
};

export const MAX_ROOM_PHOTOS = 10;
export const MAX_ROOM_PHOTO_BYTES = 5 * 1024 * 1024;
export const ROOM_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// ---------------------------------------------------------------- public search

export interface RoomSearchParams {
  keyword?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  minArea?: number | null;
  amenities?: Amenity[];
  lat?: number;
  lng?: number;
  sort?: 'price-asc' | 'price-desc' | 'newest' | 'nearest';
  limit?: number;
}

export interface RoomSearchResponse {
  items: Array<RoomListing & { distanceKm: number | null }>;
  total: number;
}

export function searchRooms(params: RoomSearchParams, signal?: AbortSignal): Promise<RoomSearchResponse> {
  const query = new URLSearchParams();
  if (params.keyword) query.set('keyword', params.keyword);
  if (params.minPrice !== undefined && params.minPrice !== null) query.set('minPrice', String(params.minPrice));
  if (params.maxPrice !== undefined && params.maxPrice !== null) query.set('maxPrice', String(params.maxPrice));
  if (params.minArea !== undefined && params.minArea !== null) query.set('minArea', String(params.minArea));
  if (params.amenities !== undefined && params.amenities.length > 0) query.set('amenities', params.amenities.join(','));
  if (params.lat !== undefined && params.lng !== undefined) {
    query.set('lat', String(params.lat));
    query.set('lng', String(params.lng));
  }
  if (params.sort) query.set('sort', params.sort);
  if (params.limit) query.set('limit', String(params.limit));
  return apiFetch<RoomSearchResponse>(`/api/rooms/search?${query.toString()}`, { signal });
}

// ---------------------------------------------------------------- labels

export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  DRAFT: 'Bản nháp',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đang hiển thị',
  REJECTED: 'Bị từ chối',
  HIDDEN: 'Đã ẩn',
};

export const ROOM_STATUS_LABEL: Record<RoomStatus, string> = {
  AVAILABLE: 'Còn trống',
  DEPOSITED: 'Đã cọc',
  OCCUPIED: 'Đang thuê',
  MAINTENANCE: 'Đang sửa',
};

export const CHARGE_TYPE_LABEL: Record<ChargeType, string> = {
  METERED: 'Theo đồng hồ',
  PER_PERSON: 'Theo người',
  PER_ROOM: 'Theo phòng',
  ONE_TIME: 'Thu một lần',
};

export const UTILITY_LABEL: Record<UtilityType, string> = {
  ELECTRICITY: 'Điện',
  WATER: 'Nước',
};
