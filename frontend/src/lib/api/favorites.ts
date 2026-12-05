import type { RoomListing } from '../types';
import { apiFetch } from './client';

export interface SavedRoom extends RoomListing {
  distanceKm: number | null;
  isAvailable: boolean;
}

export const favoritesApi = {
  list: () => apiFetch<SavedRoom[]>('/api/tenant/favorites'),
  ids: () => apiFetch<number[]>('/api/tenant/favorites/ids'),
  add: (roomId: number) => apiFetch<void>(`/api/tenant/favorites/${roomId}`, { method: 'PUT' }),
  remove: (roomId: number) => apiFetch<void>(`/api/tenant/favorites/${roomId}`, { method: 'DELETE' }),
};
