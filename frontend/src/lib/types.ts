export type Amenity =
  | 'AIR_CONDITIONER'
  | 'WATER_HEATER'
  | 'PRIVATE_WC'
  | 'KITCHEN'
  | 'BALCONY'
  | 'WINDOW'
  | 'FRIDGE'
  | 'WASHING_MACHINE'
  | 'BED'
  | 'WARDROBE'
  | 'LOFT'
  | 'PARKING'
  | 'FREE_HOURS';

export interface RoomListing {
  id: number;
  code: string;
  houseId: number;
  houseName: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  /** Monthly rent in VND */
  price: number;
  deposit: number;
  areaM2: number;
  maxOccupants: number;
  amenities: Amenity[];
  /** VND per kWh; null when the landlord has not set an electricity fee */
  electricityPrice: number | null;
  waterNote: string | null;
  imageUrl: string | null;
  /** ISO date */
  postedAt: string;
  /** Average tenant rating of the boarding house; null or missing when nobody has reviewed it. */
  rating?: RatingSummary | null;
}

export interface RatingSummary {
  average: number;
  count: number;
}

export type SortOption = 'price-asc' | 'price-desc' | 'newest' | 'nearest';

export interface RoomFilters {
  keyword: string;
  minPrice: number | null;
  maxPrice: number | null;
  minArea: number | null;
  amenities: Amenity[];
  sort: SortOption;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

// ---------- Dashboard ----------

export interface MonthlyRevenue {
  /** 'YYYY-MM' */
  period: string;
  rent: number;
  electricity: number;
  water: number;
  /** Fixed fees (wifi, rác, xe...) minus discounts. */
  services: number;
  /** Money received for that period's invoices. */
  collected: number;
}

export type RoomStatus = 'OCCUPIED' | 'DEPOSITED' | 'AVAILABLE' | 'MAINTENANCE';

export interface RoomStatusCount {
  status: RoomStatus;
  count: number;
}

export interface IncidentSummary {
  open: number;
  urgent: number;
  oldestOpenDays: number;
}

export interface LandlordDashboardData {
  landlordName: string;
  boardingHouses: Array<{ id: number; name: string }>;
  currentPeriod: string;
  revenue: MonthlyRevenue[];
  roomStatus: RoomStatusCount[];
  incidents: IncidentSummary;
  unpaidInvoices: { count: number; amount: number };
  overdueInvoices: { count: number; amount: number };
  upcomingViewings: Array<{
    id: number;
    scheduledAt: string;
    status: 'PENDING' | 'CONFIRMED';
    roomCode: string;
    tenantName: string;
  }>;
  expiringContracts: Array<{ id: number; code: string; roomCode: string; tenantName: string; endDate: string; daysLeft: number }>;
}

// ---------- Chat (mirrors backend ChatReply) ----------

export interface ChatRoomCard {
  roomId: number;
  roomCode: string;
  houseName: string;
  price: number;
  areaM2: number;
  distanceKm: number | null;
}

export interface ChatQuickReply {
  label: string;
  payload: 'CONFIRM_BOOKING' | 'CANCEL_BOOKING' | 'LOGIN';
}

export interface ChatMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  rooms?: ChatRoomCard[];
  quickReplies?: ChatQuickReply[];
}
