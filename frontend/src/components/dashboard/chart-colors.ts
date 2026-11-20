import type { RoomStatus } from '@/lib/types';

/** SVG fills need literal colors (CSS variables are not reliable in presentation attributes). Keep in sync with globals.css. */
export const CHART_COLORS = {
  rent: '#0e6e5c',
  electricity: '#e8a317',
  water: '#2b8fd6',
  services: '#9c88c9',
  collected: '#1c2430',
  grid: '#e3e6eb',
  axis: '#8a93a1',
  cursor: '#f6f7f9',
} as const;

export const ROOM_STATUS_META: Record<RoomStatus, { label: string; color: string }> = {
  OCCUPIED: { label: 'Đang thuê', color: '#0e6e5c' },
  DEPOSITED: { label: 'Đã cọc', color: '#e8a317' },
  AVAILABLE: { label: 'Còn trống', color: '#2b8fd6' },
  MAINTENANCE: { label: 'Đang sửa', color: '#b8bfca' },
};
