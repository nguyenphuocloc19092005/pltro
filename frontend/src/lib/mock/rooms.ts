import type { GeoPoint, RoomListing } from '../types';

/**
 * Mock listings around District 4 / District 7, Ho Chi Minh City.
 * Coordinates are approximate and addresses are fictitious house numbers on real streets.
 * Replace with GET /api/rooms once the backend endpoint exists.
 */

/** Reference point used for "distance to school" (approximate). */
export const REFERENCE_POINT: GeoPoint & { label: string } = {
  label: 'ĐH Nguyễn Tất Thành',
  lat: 10.7598,
  lng: 106.7082,
};

export const MOCK_ROOMS: RoomListing[] = [
  {
    id: 101, code: 'A101', houseId: 1, houseName: 'Nhà trọ An Phú', address: '48/12 Hoàng Diệu', area: 'Quận 4',
    lat: 10.7621, lng: 106.7031, price: 2_800_000, deposit: 2_800_000, areaM2: 20, maxOccupants: 2,
    amenities: ['AIR_CONDITIONER', 'PRIVATE_WC', 'LOFT', 'FREE_HOURS', 'PARKING'], electricityPrice: 3_800,
    waterNote: '100.000 ₫/người', imageUrl: null, postedAt: '2026-11-17',
  },
  {
    id: 102, code: 'A204', houseId: 1, houseName: 'Nhà trọ An Phú', address: '48/12 Hoàng Diệu', area: 'Quận 4',
    lat: 10.7621, lng: 106.7031, price: 3_300_000, deposit: 3_300_000, areaM2: 25, maxOccupants: 3,
    amenities: ['AIR_CONDITIONER', 'PRIVATE_WC', 'BALCONY', 'WINDOW', 'FREE_HOURS', 'PARKING'], electricityPrice: 3_800,
    waterNote: '100.000 ₫/người', imageUrl: null, postedAt: '2026-11-12',
  },
  {
    id: 201, code: 'P02', houseId: 2, houseName: 'Phòng trọ Đoàn Văn Bơ', address: '215 Đoàn Văn Bơ', area: 'Quận 4',
    lat: 10.7577, lng: 106.7065, price: 2_200_000, deposit: 2_000_000, areaM2: 16, maxOccupants: 2,
    amenities: ['PRIVATE_WC', 'WINDOW', 'PARKING'], electricityPrice: 3_500,
    waterNote: '18.000 ₫/m³', imageUrl: null, postedAt: '2026-11-15',
  },
  {
    id: 202, code: 'P05', houseId: 2, houseName: 'Phòng trọ Đoàn Văn Bơ', address: '215 Đoàn Văn Bơ', area: 'Quận 4',
    lat: 10.7577, lng: 106.7065, price: 2_500_000, deposit: 2_500_000, areaM2: 18, maxOccupants: 2,
    amenities: ['AIR_CONDITIONER', 'PRIVATE_WC', 'LOFT', 'PARKING'], electricityPrice: 3_500,
    waterNote: '18.000 ₫/m³', imageUrl: null, postedAt: '2026-11-03',
  },
  {
    id: 301, code: '3.02', houseId: 3, houseName: 'Căn hộ mini Tôn Đản', address: '92 Tôn Đản', area: 'Quận 4',
    lat: 10.7608, lng: 106.7102, price: 4_500_000, deposit: 9_000_000, areaM2: 30, maxOccupants: 2,
    amenities: ['AIR_CONDITIONER', 'PRIVATE_WC', 'KITCHEN', 'BALCONY', 'FRIDGE', 'WASHING_MACHINE', 'BED', 'WARDROBE', 'FREE_HOURS'],
    electricityPrice: 4_000, waterNote: '120.000 ₫/người', imageUrl: null, postedAt: '2026-11-18',
  },
  {
    id: 302, code: '4.01', houseId: 3, houseName: 'Căn hộ mini Tôn Đản', address: '92 Tôn Đản', area: 'Quận 4',
    lat: 10.7608, lng: 106.7102, price: 5_200_000, deposit: 10_400_000, areaM2: 35, maxOccupants: 3,
    amenities: ['AIR_CONDITIONER', 'PRIVATE_WC', 'KITCHEN', 'BALCONY', 'WINDOW', 'FRIDGE', 'WASHING_MACHINE', 'BED', 'WARDROBE', 'FREE_HOURS'],
    electricityPrice: 4_000, waterNote: '120.000 ₫/người', imageUrl: null, postedAt: '2026-11-09',
  },
  {
    id: 401, code: 'B03', houseId: 4, houseName: 'Nhà trọ Khánh Hội', address: '31 Bến Vân Đồn', area: 'Quận 4',
    lat: 10.7655, lng: 106.6998, price: 1_900_000, deposit: 1_900_000, areaM2: 14, maxOccupants: 1,
    amenities: ['WINDOW', 'PARKING'], electricityPrice: 3_500,
    waterNote: '80.000 ₫/người', imageUrl: null, postedAt: '2026-10-28',
  },
  {
    id: 501, code: '201', houseId: 5, houseName: 'Tân Hưng Residence', address: '17 Nguyễn Thị Thập', area: 'Quận 7',
    lat: 10.7404, lng: 106.7046, price: 3_800_000, deposit: 3_800_000, areaM2: 26, maxOccupants: 2,
    amenities: ['AIR_CONDITIONER', 'PRIVATE_WC', 'KITCHEN', 'WATER_HEATER', 'BALCONY', 'FREE_HOURS', 'PARKING'],
    electricityPrice: 3_800, waterNote: '100.000 ₫/người', imageUrl: null, postedAt: '2026-11-16',
  },
  {
    id: 502, code: '305', houseId: 5, houseName: 'Tân Hưng Residence', address: '17 Nguyễn Thị Thập', area: 'Quận 7',
    lat: 10.7404, lng: 106.7046, price: 3_500_000, deposit: 3_500_000, areaM2: 22, maxOccupants: 2,
    amenities: ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'WINDOW', 'FREE_HOURS', 'PARKING'],
    electricityPrice: 3_800, waterNote: '100.000 ₫/người', imageUrl: null, postedAt: '2026-11-06',
  },
  {
    id: 601, code: 'G1', houseId: 6, houseName: 'Phòng trọ Huỳnh Tấn Phát', address: '402/8 Huỳnh Tấn Phát', area: 'Quận 7',
    lat: 10.7448, lng: 106.7299, price: 2_400_000, deposit: 2_400_000, areaM2: 18, maxOccupants: 2,
    amenities: ['PRIVATE_WC', 'LOFT', 'WINDOW', 'PARKING'], electricityPrice: 3_500,
    waterNote: '20.000 ₫/m³', imageUrl: null, postedAt: '2026-11-14',
  },
  {
    id: 701, code: 'S2', houseId: 7, houseName: 'Studio Lê Văn Lương', address: '65 Lê Văn Lương', area: 'Quận 7',
    lat: 10.7336, lng: 106.7016, price: 4_200_000, deposit: 4_200_000, areaM2: 28, maxOccupants: 2,
    amenities: ['AIR_CONDITIONER', 'PRIVATE_WC', 'KITCHEN', 'FRIDGE', 'BED', 'WARDROBE', 'WINDOW', 'FREE_HOURS'],
    electricityPrice: 3_800, waterNote: '100.000 ₫/người', imageUrl: null, postedAt: '2026-11-11',
  },
  {
    id: 801, code: 'C08', houseId: 8, houseName: 'Nhà trọ Xóm Chiếu', address: '120 Xóm Chiếu', area: 'Quận 4',
    lat: 10.7589, lng: 106.7139, price: 2_000_000, deposit: 2_000_000, areaM2: 15, maxOccupants: 2,
    amenities: ['LOFT', 'PARKING', 'WINDOW'], electricityPrice: 3_500,
    waterNote: '90.000 ₫/người', imageUrl: null, postedAt: '2026-11-19',
  },
];
