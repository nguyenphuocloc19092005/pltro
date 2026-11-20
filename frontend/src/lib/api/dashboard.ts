import type { LandlordDashboardData } from '../types';
import { apiFetch } from './client';

export function getLandlordDashboard(boardingHouseId: number | null): Promise<LandlordDashboardData> {
  const query = boardingHouseId !== null ? `?boardingHouseId=${boardingHouseId}` : '';
  return apiFetch<LandlordDashboardData>(`/api/landlord/dashboard${query}`);
}
