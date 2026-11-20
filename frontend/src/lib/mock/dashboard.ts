import type { LandlordDashboardData } from '../types';

/**
 * Mock for a landlord with 3 boarding houses / 40 rooms.
 * Seasonal pattern: electricity peaks in the hot months (June–August) because of air conditioning.
 * No longer used by the dashboard page (it calls GET /api/landlord/dashboard); kept for UI tests.
 */
export const MOCK_DASHBOARD: LandlordDashboardData = {
  landlordName: 'Nguyễn Văn Hùng',
  boardingHouses: [
    { id: 1, name: 'Nhà trọ An Phú' },
    { id: 2, name: 'Phòng trọ Đoàn Văn Bơ' },
    { id: 3, name: 'Căn hộ mini Tôn Đản' },
  ],
  currentPeriod: '2026-11',
  revenue: [
    { period: '2026-06', rent: 121_400_000, electricity: 23_850_000, water: 6_900_000, services: 4_200_000, collected: 0 },
    { period: '2026-07', rent: 124_700_000, electricity: 24_620_000, water: 7_050_000, services: 4_200_000, collected: 0 },
    { period: '2026-08', rent: 126_300_000, electricity: 22_910_000, water: 7_100_000, services: 4_200_000, collected: 0 },
    { period: '2026-09', rent: 119_800_000, electricity: 19_340_000, water: 6_750_000, services: 4_200_000, collected: 0 },
    { period: '2026-10', rent: 123_600_000, electricity: 17_480_000, water: 6_980_000, services: 4_200_000, collected: 0 },
    { period: '2026-11', rent: 128_500_000, electricity: 17_920_000, water: 7_200_000, services: 4_200_000, collected: 0 },
  ],
  roomStatus: [
    { status: 'OCCUPIED', count: 35 },
    { status: 'DEPOSITED', count: 2 },
    { status: 'AVAILABLE', count: 2 },
    { status: 'MAINTENANCE', count: 1 },
  ],
  incidents: { open: 4, urgent: 1, oldestOpenDays: 3 },
  unpaidInvoices: { count: 6, amount: 23_450_000 },
  overdueInvoices: { count: 1, amount: 3_100_000 },
  upcomingViewings: [],
  expiringContracts: [],
};
