import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Room, RoomReview, ServiceFee } from '../../database/entities';
import type { RoomAmenity } from '../../database/entities/room.entity';
import { ChargeType, ListingStatus, RoomStatus, UtilityType } from '../../database/enums';
import type { SearchRoomsQueryDto } from './dto/properties.dto';

/** Shape consumed by the Next.js search page (frontend/src/lib/types.ts RoomListing). */
export interface RoomListingView {
  id: number;
  code: string;
  houseId: number;
  houseName: string;
  address: string;
  area: string;
  lat: number;
  lng: number;
  price: number;
  deposit: number;
  areaM2: number;
  maxOccupants: number;
  amenities: RoomAmenity[];
  electricityPrice: number | null;
  waterNote: string | null;
  imageUrl: string | null;
  postedAt: string;
  distanceKm: number | null;
  /** Average tenant rating of the boarding house; null when nobody has reviewed it yet. */
  rating: RatingSummary | null;
}

export interface RatingSummary {
  average: number;
  count: number;
}

/** A saved room: may no longer be available, so the card can grey it out. */
export interface SavedRoomView extends RoomListingView {
  isAvailable: boolean;
}

export interface RoomFeeView {
  name: string;
  chargeType: ChargeType;
  unitPrice: number;
  unit: string;
}

/** Full room page (/phong/:id): listing fields plus gallery, house info, fees and sibling rooms. */
export interface RoomDetailView extends RoomListingView {
  floor: number;
  imageUrls: string[];
  isAvailable: boolean;
  houseDescription: string | null;
  houseRules: string | null;
  landlordName: string;
  landlordVerified: boolean;
  fees: RoomFeeView[];
  otherRooms: Array<{ id: number; code: string; price: number; areaM2: number }>;
}

export interface RoomSearchPage {
  items: RoomListingView[];
  total: number;
}

const DEFAULT_LIMIT = 60;
const EARTH_RADIUS_KM = 6371;
const vnd = new Intl.NumberFormat('vi-VN');

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const h =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Public, read-only search over APPROVED houses and AVAILABLE rooms. */
@Injectable()
export class PublicRoomsService {
  constructor(
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(ServiceFee) private readonly fees: Repository<ServiceFee>,
    @InjectRepository(RoomReview) private readonly reviews: Repository<RoomReview>,
  ) {}

  async search(query: SearchRoomsQueryDto): Promise<RoomSearchPage> {
    const qb = this.rooms
      .createQueryBuilder('room')
      .innerJoinAndSelect('room.boardingHouse', 'house')
      .where('room.status = :status', { status: RoomStatus.AVAILABLE })
      .andWhere('house.listingStatus = :listing', { listing: ListingStatus.APPROVED });

    if (query.minPrice !== undefined) {
      qb.andWhere('room.basePrice >= :minPrice', { minPrice: query.minPrice });
    }
    if (query.maxPrice !== undefined) {
      qb.andWhere('room.basePrice <= :maxPrice', { maxPrice: query.maxPrice });
    }
    if (query.minArea !== undefined) {
      qb.andWhere('room.areaM2 >= :minArea', { minArea: query.minArea });
    }
    (query.amenities ?? []).forEach((amenity, index) => {
      qb.andWhere(`JSON_CONTAINS(room.amenities, :amenity${index})`, { [`amenity${index}`]: JSON.stringify(amenity) });
    });
    if (query.keyword !== undefined && query.keyword !== '') {
      const keyword = `%${query.keyword.replace(/[%_]/g, '')}%`;
      qb.andWhere(
        '(house.name LIKE :keyword OR house.addressLine LIKE :keyword OR house.wardName LIKE :keyword OR house.provinceName LIKE :keyword OR room.code LIKE :keyword)',
        { keyword },
      );
    }

    const sort = query.sort ?? (query.lat !== undefined ? 'nearest' : 'newest');
    if (sort === 'price-asc') qb.orderBy('room.basePrice', 'ASC');
    if (sort === 'price-desc') qb.orderBy('room.basePrice', 'DESC');
    if (sort === 'newest' || sort === 'nearest') qb.orderBy('room.createdAt', 'DESC');

    const [rooms, total] = await qb.take(query.limit ?? DEFAULT_LIMIT).getManyAndCount();
    const houseIds = [...new Set(rooms.map((room) => room.boardingHouseId))];
    const [priceInfo, ratings] = await Promise.all([this.loadPriceInfo(houseIds), this.loadRatings(houseIds)]);

    const items = rooms.map((room) =>
      this.toView(room, priceInfo.get(room.boardingHouseId), query, ratings.get(room.boardingHouseId) ?? null),
    );
    if (sort === 'nearest' && query.lat !== undefined) {
      items.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    }
    return { items, total };
  }

  async getRoom(roomId: number): Promise<RoomDetailView> {
    const room = await this.rooms.findOne({
      where: { id: roomId },
      relations: { boardingHouse: { landlord: true } },
    });
    if (room === null || room.boardingHouse.listingStatus !== ListingStatus.APPROVED) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    const house = room.boardingHouse;
    const [priceInfo, ratings, fees, siblings] = await Promise.all([
      this.loadPriceInfo([room.boardingHouseId]),
      this.loadRatings([room.boardingHouseId]),
      this.fees.find({
        where: { boardingHouseId: house.id, isActive: true },
        order: { chargeType: 'ASC', id: 'ASC' },
      }),
      this.rooms.find({
        where: { boardingHouseId: house.id, status: RoomStatus.AVAILABLE },
        order: { basePrice: 'ASC' },
        take: 7,
      }),
    ]);

    return {
      ...this.toView(room, priceInfo.get(room.boardingHouseId), {}, ratings.get(room.boardingHouseId) ?? null),
      floor: room.floor,
      imageUrls: room.imageUrls,
      isAvailable: room.status === RoomStatus.AVAILABLE,
      houseDescription: house.description,
      houseRules: house.rules,
      landlordName: house.landlord.fullName,
      landlordVerified: house.landlord.landlordVerifiedAt !== null,
      fees: fees.map((fee) => ({ name: fee.name, chargeType: fee.chargeType, unitPrice: fee.unitPrice, unit: fee.unit })),
      otherRooms: siblings
        .filter((sibling) => sibling.id !== room.id)
        .slice(0, 6)
        .map((sibling) => ({ id: sibling.id, code: sibling.code, price: sibling.basePrice, areaM2: sibling.areaM2 })),
    };
  }

  /** Rooms in the given order (e.g. a tenant's saved list); rooms of houses no longer listed are skipped. */
  async listByIds(roomIds: number[]): Promise<SavedRoomView[]> {
    if (roomIds.length === 0) {
      return [];
    }
    const rooms = await this.rooms.find({ where: { id: In(roomIds) }, relations: { boardingHouse: true } });
    // The relation is missing when the house was soft-deleted.
    const listed = rooms.filter(
      (room) => (room.boardingHouse as Room['boardingHouse'] | null | undefined)?.listingStatus === ListingStatus.APPROVED,
    );
    const houseIds = [...new Set(listed.map((room) => room.boardingHouseId))];
    const [priceInfo, ratings] = await Promise.all([this.loadPriceInfo(houseIds), this.loadRatings(houseIds)]);
    const byId = new Map(listed.map((room) => [room.id, room]));
    return roomIds.flatMap((id) => {
      const room = byId.get(id);
      if (room === undefined) {
        return [];
      }
      return [
        {
          ...this.toView(room, priceInfo.get(room.boardingHouseId), {}, ratings.get(room.boardingHouseId) ?? null),
          isAvailable: room.status === RoomStatus.AVAILABLE,
        },
      ];
    });
  }

  /** Average rating per boarding house, one grouped query. */
  private async loadRatings(houseIds: number[]): Promise<Map<number, RatingSummary>> {
    const result = new Map<number, RatingSummary>();
    if (houseIds.length === 0) {
      return result;
    }
    const rows = await this.reviews
      .createQueryBuilder('review')
      .select('review.boardingHouseId', 'houseId')
      .addSelect('AVG(review.rating)', 'average')
      .addSelect('COUNT(*)', 'count')
      .where('review.boardingHouseId IN (:...houseIds)', { houseIds })
      .groupBy('review.boardingHouseId')
      .getRawMany<{ houseId: string | number; average: string | number; count: string | number }>();
    for (const row of rows) {
      result.set(Number(row.houseId), {
        average: Math.round(Number(row.average) * 10) / 10,
        count: Number(row.count),
      });
    }
    return result;
  }

  /** Electricity price and a short water description per house, from its active service fees. */
  private async loadPriceInfo(houseIds: number[]): Promise<Map<number, { electricity: number | null; water: string | null }>> {
    const result = new Map<number, { electricity: number | null; water: string | null }>();
    if (houseIds.length === 0) {
      return result;
    }
    const fees = await this.fees.find({ where: { boardingHouseId: In(houseIds), isActive: true } });
    for (const fee of fees) {
      const info = result.get(fee.boardingHouseId) ?? { electricity: null, water: null };
      if (fee.chargeType === ChargeType.METERED && fee.utilityType === UtilityType.ELECTRICITY) {
        info.electricity = fee.unitPrice;
      } else if (fee.chargeType === ChargeType.METERED && fee.utilityType === UtilityType.WATER) {
        info.water = `${vnd.format(fee.unitPrice)} ₫/${fee.unit}`;
      } else if (info.water === null && /nước|nuoc/i.test(fee.name)) {
        info.water = `${vnd.format(fee.unitPrice)} ₫/${fee.unit}`;
      }
      result.set(fee.boardingHouseId, info);
    }
    return result;
  }

  private toView(
    room: Room,
    prices: { electricity: number | null; water: string | null } | undefined,
    query: Pick<SearchRoomsQueryDto, 'lat' | 'lng'>,
    rating: RatingSummary | null,
  ): RoomListingView {
    const house = room.boardingHouse;
    const distanceKm =
      query.lat !== undefined && query.lng !== undefined
        ? Math.round(haversineKm(query.lat, query.lng, house.latitude, house.longitude) * 100) / 100
        : null;
    return {
      id: room.id,
      code: room.code,
      houseId: house.id,
      houseName: house.name,
      address: house.addressLine,
      area: [house.wardName, house.provinceName].filter((part) => part !== '').join(', '),
      lat: house.latitude,
      lng: house.longitude,
      price: room.basePrice,
      deposit: room.defaultDeposit,
      areaM2: room.areaM2,
      maxOccupants: room.maxOccupants,
      amenities: room.amenities,
      electricityPrice: prices?.electricity ?? null,
      waterNote: prices?.water ?? null,
      imageUrl: room.imageUrls[0] ?? null,
      postedAt: room.createdAt.toISOString().slice(0, 10),
      distanceKm,
      rating,
    };
  }
}
