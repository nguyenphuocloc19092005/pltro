import { haversineKm } from './format';
import type { GeoPoint, RoomFilters, RoomListing } from './types';

export const DEFAULT_FILTERS: RoomFilters = {
  keyword: '',
  minPrice: null,
  maxPrice: null,
  minArea: null,
  amenities: [],
  sort: 'nearest',
};

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export interface RoomWithDistance extends RoomListing {
  distanceKm: number;
}

/** Client-side filtering for the mock data; the same filters map 1:1 to API query params later. */
export function filterRooms(rooms: RoomListing[], filters: RoomFilters, reference: GeoPoint): RoomWithDistance[] {
  const keyword = normalize(filters.keyword.trim());

  const result = rooms
    .filter((room) => filters.minPrice === null || room.price >= filters.minPrice)
    .filter((room) => filters.maxPrice === null || room.price <= filters.maxPrice)
    .filter((room) => filters.minArea === null || room.areaM2 >= filters.minArea)
    .filter((room) => filters.amenities.every((amenity) => room.amenities.includes(amenity)))
    .filter(
      (room) =>
        keyword === '' ||
        normalize(`${room.houseName} ${room.address} ${room.area} ${room.code}`).includes(keyword),
    )
    .map((room) => ({ ...room, distanceKm: haversineKm(reference, room) }));

  switch (filters.sort) {
    case 'price-asc':
      return result.sort((a, b) => a.price - b.price);
    case 'price-desc':
      return result.sort((a, b) => b.price - a.price);
    case 'newest':
      return result.sort((a, b) => b.postedAt.localeCompare(a.postedAt));
    case 'nearest':
      return result.sort((a, b) => a.distanceKm - b.distanceKm);
  }
}

export function countActiveFilters(filters: RoomFilters): number {
  return (
    (filters.minPrice !== null || filters.maxPrice !== null ? 1 : 0) +
    (filters.minArea !== null ? 1 : 0) +
    filters.amenities.length
  );
}
