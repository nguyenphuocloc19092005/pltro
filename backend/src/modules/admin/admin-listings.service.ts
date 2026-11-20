import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BoardingHouse, Room, ServiceFee } from '../../database/entities';
import type { RoomAmenity } from '../../database/entities/room.entity';
import {
  ChargeType,
  ListingStatus,
  NotificationRefType,
  NotificationType,
  RoomStatus,
  UtilityType,
} from '../../database/enums';
import { NotificationsService } from '../notifications/notifications.service';
import type { ReviewListingDto } from '../properties/dto/properties.dto';
import type { AdminListingsQueryDto, TakedownListingDto } from './dto/admin.dto';

export interface AdminLandlordView {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  verified: boolean;
  isActive: boolean;
}

export interface AdminListingView {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  listingStatus: ListingStatus;
  rejectReason: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  landlord: AdminLandlordView;
  roomCount: number;
  availableCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  photoCount: number;
}

export interface AdminListingDetail extends AdminListingView {
  description: string | null;
  rules: string | null;
  hasPayoutAccount: boolean;
  rooms: Array<{
    id: number;
    code: string;
    floor: number;
    areaM2: number;
    basePrice: number;
    defaultDeposit: number;
    maxOccupants: number;
    status: RoomStatus;
    amenities: RoomAmenity[];
    imageUrls: string[];
  }>;
  fees: Array<{ id: number; name: string; chargeType: ChargeType; utilityType: UtilityType | null; unitPrice: number; unit: string }>;
}

const LIST_LIMIT = 200;

/** Listing moderation (/api/admin/listings). */
@Injectable()
export class AdminListingsService {
  constructor(
    @InjectRepository(BoardingHouse) private readonly houses: Repository<BoardingHouse>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(ServiceFee) private readonly fees: Repository<ServiceFee>,
    private readonly notifications: NotificationsService,
  ) {}

  async list(query: AdminListingsQueryDto): Promise<AdminListingView[]> {
    const qb = this.houses.createQueryBuilder('house').innerJoinAndSelect('house.landlord', 'landlord');
    if (query.status !== undefined) {
      qb.andWhere('house.listingStatus = :status', { status: query.status });
    }
    if (query.q !== undefined && query.q !== '') {
      const keyword = `%${query.q.replace(/[%_]/g, '')}%`;
      qb.andWhere(
        '(house.name LIKE :keyword OR house.addressLine LIKE :keyword OR landlord.fullName LIKE :keyword OR landlord.email LIKE :keyword OR landlord.phone LIKE :keyword)',
        { keyword },
      );
    }
    // Pending: oldest request first (fair queue). Others: most recently changed first.
    qb.orderBy('house.updatedAt', query.status === ListingStatus.PENDING ? 'ASC' : 'DESC').take(LIST_LIMIT);

    const houses = await qb.getMany();
    const stats = await this.roomStats(houses.map((house) => house.id));
    return houses.map((house) => this.toView(house, stats.get(house.id)));
  }

  async get(id: number): Promise<AdminListingDetail> {
    const house = await this.houses.findOne({ where: { id }, relations: { landlord: true } });
    if (house === null) {
      throw new NotFoundException('Không tìm thấy dãy trọ');
    }
    const [rooms, fees, stats] = await Promise.all([
      this.rooms.find({ where: { boardingHouseId: id }, order: { floor: 'ASC', code: 'ASC' } }),
      this.fees.find({ where: { boardingHouseId: id, isActive: true }, order: { id: 'ASC' } }),
      this.roomStats([id]),
    ]);
    return {
      ...this.toView(house, stats.get(id)),
      description: house.description,
      rules: house.rules,
      hasPayoutAccount: house.payoutBankBin !== null && house.payoutAccountNo !== null,
      rooms: rooms.map((room) => ({
        id: room.id,
        code: room.code,
        floor: room.floor,
        areaM2: room.areaM2,
        basePrice: room.basePrice,
        defaultDeposit: room.defaultDeposit,
        maxOccupants: room.maxOccupants,
        status: room.status,
        amenities: room.amenities,
        imageUrls: room.imageUrls,
      })),
      fees: fees.map((fee) => ({
        id: fee.id,
        name: fee.name,
        chargeType: fee.chargeType,
        utilityType: fee.utilityType,
        unitPrice: fee.unitPrice,
        unit: fee.unit,
      })),
    };
  }

  async review(id: number, dto: ReviewListingDto): Promise<AdminListingDetail> {
    const house = await this.houses.findOne({ where: { id } });
    if (house === null) {
      throw new NotFoundException('Không tìm thấy dãy trọ');
    }
    // Conditional update so two admins reviewing at once cannot both win.
    const result = await this.houses.update(
      { id, listingStatus: ListingStatus.PENDING },
      dto.approve
        ? { listingStatus: ListingStatus.APPROVED, approvedAt: new Date(), rejectReason: null }
        : { listingStatus: ListingStatus.REJECTED, rejectReason: dto.reason ?? null },
    );
    if ((result.affected ?? 0) === 0) {
      throw new BadRequestException('Tin đăng không còn ở trạng thái chờ duyệt');
    }

    await this.notifications.notify({
      userId: house.landlordId,
      type: NotificationType.LISTING_REVIEWED,
      title: dto.approve ? `Tin "${house.name}" đã được duyệt` : `Tin "${house.name}" chưa được duyệt`,
      body: dto.approve
        ? 'Các phòng trống đã hiển thị trên trang tìm phòng.'
        : `Lý do: ${dto.reason ?? ''}. Bạn chỉnh sửa rồi gửi duyệt lại nhé.`,
      refType: NotificationRefType.BOARDING_HOUSE,
      refId: house.id,
    });
    return this.get(id);
  }

  /** Removes an approved listing from search (spam, wrong info...). The landlord must fix it and resubmit. */
  async takedown(id: number, dto: TakedownListingDto): Promise<AdminListingDetail> {
    const house = await this.houses.findOne({ where: { id } });
    if (house === null) {
      throw new NotFoundException('Không tìm thấy dãy trọ');
    }
    const result = await this.houses.update(
      { id, listingStatus: In([ListingStatus.APPROVED, ListingStatus.HIDDEN]) },
      // approvedAt is cleared so a later owner "show" cannot bypass review.
      { listingStatus: ListingStatus.REJECTED, rejectReason: dto.reason, approvedAt: null },
    );
    if ((result.affected ?? 0) === 0) {
      throw new BadRequestException('Chỉ gỡ được tin đang hiển thị hoặc đang ẩn');
    }

    await this.notifications.notify({
      userId: house.landlordId,
      type: NotificationType.LISTING_REVIEWED,
      title: `Tin "${house.name}" đã bị gỡ khỏi trang tìm phòng`,
      body: `Lý do: ${dto.reason}. Bạn chỉnh sửa rồi gửi duyệt lại nhé.`,
      refType: NotificationRefType.BOARDING_HOUSE,
      refId: house.id,
    });
    return this.get(id);
  }

  private async roomStats(
    houseIds: number[],
  ): Promise<Map<number, { roomCount: number; availableCount: number; minPrice: number | null; maxPrice: number | null; photoCount: number }>> {
    const result = new Map<
      number,
      { roomCount: number; availableCount: number; minPrice: number | null; maxPrice: number | null; photoCount: number }
    >();
    if (houseIds.length === 0) {
      return result;
    }
    const rows = await this.rooms
      .createQueryBuilder('room')
      .where('room.boardingHouseId IN (:...houseIds)', { houseIds })
      .select('room.boardingHouseId', 'houseId')
      .addSelect('COUNT(*)', 'roomCount')
      .addSelect('SUM(CASE WHEN room.status = :available THEN 1 ELSE 0 END)', 'availableCount')
      .addSelect('MIN(room.basePrice)', 'minPrice')
      .addSelect('MAX(room.basePrice)', 'maxPrice')
      .addSelect('SUM(JSON_LENGTH(room.imageUrls))', 'photoCount')
      .setParameter('available', RoomStatus.AVAILABLE)
      .groupBy('room.boardingHouseId')
      .getRawMany<{
        houseId: string | number;
        roomCount: string;
        availableCount: string | null;
        minPrice: string | null;
        maxPrice: string | null;
        photoCount: string | null;
      }>();
    for (const row of rows) {
      result.set(Number(row.houseId), {
        roomCount: Number(row.roomCount),
        availableCount: Number(row.availableCount ?? 0),
        minPrice: row.minPrice !== null ? Number(row.minPrice) : null,
        maxPrice: row.maxPrice !== null ? Number(row.maxPrice) : null,
        photoCount: Number(row.photoCount ?? 0),
      });
    }
    return result;
  }

  private toView(
    house: BoardingHouse,
    stats: { roomCount: number; availableCount: number; minPrice: number | null; maxPrice: number | null; photoCount: number } | undefined,
  ): AdminListingView {
    return {
      id: house.id,
      name: house.name,
      address: [house.addressLine, house.wardName, house.provinceName].filter((part) => part !== '').join(', '),
      latitude: house.latitude,
      longitude: house.longitude,
      listingStatus: house.listingStatus,
      rejectReason: house.rejectReason,
      approvedAt: house.approvedAt?.toISOString() ?? null,
      createdAt: house.createdAt.toISOString(),
      updatedAt: house.updatedAt.toISOString(),
      landlord: {
        id: house.landlord.id,
        fullName: house.landlord.fullName,
        email: house.landlord.email,
        phone: house.landlord.phone,
        verified: house.landlord.landlordVerifiedAt !== null,
        isActive: house.landlord.isActive,
      },
      roomCount: stats?.roomCount ?? 0,
      availableCount: stats?.availableCount ?? 0,
      minPrice: stats?.minPrice ?? null,
      maxPrice: stats?.maxPrice ?? null,
      photoCount: stats?.photoCount ?? 0,
    };
  }
}
