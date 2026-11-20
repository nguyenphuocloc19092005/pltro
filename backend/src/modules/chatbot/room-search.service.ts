import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import type { RoomCard } from '../../database/chat-json.types';
import { Room } from '../../database/entities';
import { ListingStatus, RoomStatus } from '../../database/enums';
import type { AiSearchFilters } from './ai-contract';
import { GeocodingService, type GeoPoint } from './geocoding.service';

export interface RoomSearchResult {
  rooms: RoomCard[];
  /** How the location filter was applied: by distance, by address text, or not at all. */
  locationMode: 'distance' | 'text' | 'none';
  radiusKm: number | null;
}

const EARTH_RADIUS_KM = 6371;
const MAX_CANDIDATES = 200;

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Executes the filters extracted by the AI against MySQL. The AI never touches the database. */
@Injectable()
export class RoomSearchService {
  constructor(
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    private readonly geocoding: GeocodingService,
    private readonly config: ConfigService,
  ) {}

  async search(filters: AiSearchFilters, limit = 5): Promise<RoomSearchResult> {
    if (filters.locationText !== null) {
      const point = await this.geocoding.geocode(filters.locationText);
      if (point !== null) {
        const baseRadius = Number(this.config.get<string>('SEARCH_RADIUS_KM') ?? '3');
        for (const radiusKm of [baseRadius, baseRadius * 2.5]) {
          const rooms = await this.searchByDistance(filters, point, radiusKm, limit);
          if (rooms.length > 0) {
            return { rooms, locationMode: 'distance', radiusKm };
          }
        }
      }
      const rooms = await this.searchByText(filters, filters.locationText, limit);
      if (rooms.length > 0) {
        return { rooms, locationMode: 'text', radiusKm: null };
      }
      return { rooms: [], locationMode: point !== null ? 'distance' : 'text', radiusKm: null };
    }

    const rooms = (await this.baseQuery(filters).orderBy('room.basePrice', 'ASC').take(limit).getMany()).map((room) =>
      this.toCard(room, null),
    );
    return { rooms, locationMode: 'none', radiusKm: null };
  }

  /** Loads rooms by id keeping the given order (used to rebuild "last search results"). */
  async findCardsByIds(ids: number[]): Promise<RoomCard[]> {
    if (ids.length === 0) {
      return [];
    }
    const rooms = await this.rooms.find({ where: { id: In(ids) }, relations: { boardingHouse: true } });
    const byId = new Map(rooms.map((room) => [room.id, room]));
    return ids.flatMap((id) => {
      const room = byId.get(id);
      return room !== undefined ? [this.toCard(room, null)] : [];
    });
  }

  private async searchByDistance(
    filters: AiSearchFilters,
    point: GeoPoint,
    radiusKm: number,
    limit: number,
  ): Promise<RoomCard[]> {
    const latDelta = radiusKm / 111;
    const lngDelta = radiusKm / (111 * Math.cos((point.lat * Math.PI) / 180));
    // Bounding box uses idx_boarding_houses_geo; exact distance is computed in memory.
    const candidates = await this.baseQuery(filters)
      .andWhere('house.latitude BETWEEN :minLat AND :maxLat', { minLat: point.lat - latDelta, maxLat: point.lat + latDelta })
      .andWhere('house.longitude BETWEEN :minLng AND :maxLng', { minLng: point.lng - lngDelta, maxLng: point.lng + lngDelta })
      .take(MAX_CANDIDATES)
      .getMany();

    return candidates
      .map((room) => ({
        room,
        distance: haversineKm(point, { lat: room.boardingHouse.latitude, lng: room.boardingHouse.longitude }),
      }))
      .filter((item) => item.distance <= radiusKm)
      .sort((a, b) => a.distance - b.distance || a.room.basePrice - b.room.basePrice)
      .slice(0, limit)
      .map((item) => this.toCard(item.room, item.distance));
  }

  private async searchByText(filters: AiSearchFilters, locationText: string, limit: number): Promise<RoomCard[]> {
    const keyword = `%${locationText.replace(/^(gần|ở|tại|khu vực|quanh)\s+/i, '').replace(/[%_]/g, '')}%`;
    const rooms = await this.baseQuery(filters)
      .andWhere('(house.addressLine LIKE :keyword OR house.name LIKE :keyword)', { keyword })
      .orderBy('room.basePrice', 'ASC')
      .take(limit)
      .getMany();
    return rooms.map((room) => this.toCard(room, null));
  }

  private baseQuery(filters: AiSearchFilters): SelectQueryBuilder<Room> {
    const qb = this.rooms
      .createQueryBuilder('room')
      .innerJoinAndSelect('room.boardingHouse', 'house')
      .where('room.status = :status', { status: RoomStatus.AVAILABLE })
      .andWhere('house.listingStatus = :listing', { listing: ListingStatus.APPROVED });

    if (filters.minPrice !== null) {
      qb.andWhere('room.basePrice >= :minPrice', { minPrice: filters.minPrice });
    }
    if (filters.maxPrice !== null) {
      qb.andWhere('room.basePrice <= :maxPrice', { maxPrice: filters.maxPrice });
    }
    if (filters.minArea !== null) {
      qb.andWhere('room.areaM2 >= :minArea', { minArea: filters.minArea });
    }
    if (filters.occupants !== null) {
      qb.andWhere('room.maxOccupants >= :occupants', { occupants: filters.occupants });
    }
    filters.amenities.forEach((amenity, index) => {
      qb.andWhere(`JSON_CONTAINS(room.amenities, :amenity${index})`, { [`amenity${index}`]: JSON.stringify(amenity) });
    });
    return qb;
  }

  private toCard(room: Room, distanceKm: number | null): RoomCard {
    return {
      roomId: room.id,
      roomCode: room.code,
      houseId: room.boardingHouse.id,
      houseName: room.boardingHouse.name,
      address: room.boardingHouse.addressLine,
      price: room.basePrice,
      deposit: room.defaultDeposit,
      areaM2: room.areaM2,
      maxOccupants: room.maxOccupants,
      amenities: room.amenities,
      thumbnailUrl: room.imageUrls[0] ?? null,
      distanceKm: distanceKm !== null ? Math.round(distanceKm * 10) / 10 : null,
    };
  }
}
