import {
  AirVent,
  Bath,
  BedDouble,
  Bike,
  Clock,
  CookingPot,
  DoorOpen,
  Layers,
  type LucideIcon,
  Refrigerator,
  Shirt,
  ShowerHead,
  WashingMachine,
  Wind,
} from 'lucide-react';
import type { Amenity } from './types';

export interface AmenityMeta {
  label: string;
  icon: LucideIcon;
}

export const AMENITIES: Record<Amenity, AmenityMeta> = {
  AIR_CONDITIONER: { label: 'Máy lạnh', icon: AirVent },
  WATER_HEATER: { label: 'Nước nóng', icon: ShowerHead },
  PRIVATE_WC: { label: 'WC riêng', icon: Bath },
  KITCHEN: { label: 'Bếp', icon: CookingPot },
  BALCONY: { label: 'Ban công', icon: DoorOpen },
  WINDOW: { label: 'Cửa sổ', icon: Wind },
  FRIDGE: { label: 'Tủ lạnh', icon: Refrigerator },
  WASHING_MACHINE: { label: 'Máy giặt', icon: WashingMachine },
  BED: { label: 'Giường', icon: BedDouble },
  WARDROBE: { label: 'Tủ đồ', icon: Shirt },
  LOFT: { label: 'Gác lửng', icon: Layers },
  PARKING: { label: 'Chỗ để xe', icon: Bike },
  FREE_HOURS: { label: 'Giờ giấc tự do', icon: Clock },
};

/** Order shown in the amenity filter: most-asked first. */
export const AMENITY_FILTER_ORDER: Amenity[] = [
  'AIR_CONDITIONER',
  'PRIVATE_WC',
  'FREE_HOURS',
  'LOFT',
  'BALCONY',
  'WINDOW',
  'KITCHEN',
  'WATER_HEATER',
  'WASHING_MACHINE',
  'FRIDGE',
  'PARKING',
  'BED',
  'WARDROBE',
];
