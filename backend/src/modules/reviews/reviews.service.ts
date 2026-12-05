import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { addDays, todayInVietnam } from '../../common/utils/date.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { Contract, Room, RoomReview } from '../../database/entities';
import { ContractStatus, ListingStatus, NotificationRefType, NotificationType, UserRole } from '../../database/enums';
import { NotificationsService } from '../notifications/notifications.service';
import type { LandlordReviewsQueryDto, ReplyReviewDto, UpsertReviewDto } from './dto/reviews.dto';

export interface PublicReviewView {
  id: number;
  rating: number;
  comment: string;
  /** Shortened name, e.g. "Lộc N." */
  tenantName: string;
  roomCode: string;
  /** 'YYYY-MM' the stay started. */
  stayedFrom: string;
  createdAt: string;
  landlordReply: string | null;
  repliedAt: string | null;
}

export interface RoomReviewsView {
  average: number | null;
  count: number;
  /** Number of reviews per star, index 0 = 1 star. */
  distribution: [number, number, number, number, number];
  items: PublicReviewView[];
}

export interface TenantReviewView {
  id: number;
  contractId: number;
  rating: number;
  comment: string;
  landlordReply: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LandlordReviewView extends PublicReviewView {
  tenantFullName: string;
  boardingHouse: { id: number; name: string };
}

/** Tenants can review once they have lived in the room for a week, and after the contract ends. */
const MIN_STAY_DAYS = 7;
const PUBLIC_LIMIT = 50;
const LANDLORD_LIMIT = 200;

/** "Nguyễn Phước Lộc" -> "Lộc N." (Vietnamese given name last). */
function shortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter((word) => word !== '');
  if (words.length === 0) return 'Người thuê';
  if (words.length === 1) return words[0];
  return `${words[words.length - 1]} ${words[0].charAt(0).toUpperCase()}.`;
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(RoomReview) private readonly reviews: Repository<RoomReview>,
    @InjectRepository(Contract) private readonly contracts: Repository<Contract>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------- Public ----------

  /** Reviews of the whole boarding house the room belongs to. */
  async forRoom(roomId: number): Promise<RoomReviewsView> {
    const room = await this.rooms.findOne({ where: { id: roomId }, relations: { boardingHouse: true } });
    if (room === null || room.boardingHouse.listingStatus !== ListingStatus.APPROVED) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    const rows = await this.reviews
      .createQueryBuilder('review')
      .select('review.rating', 'rating')
      .addSelect('COUNT(*)', 'count')
      .where('review.boardingHouseId = :houseId', { houseId: room.boardingHouseId })
      .groupBy('review.rating')
      .getRawMany<{ rating: string | number; count: string | number }>();

    const distribution: [number, number, number, number, number] = [0, 0, 0, 0, 0];
    let total = 0;
    let sum = 0;
    for (const row of rows) {
      const rating = Number(row.rating);
      const count = Number(row.count);
      if (rating >= 1 && rating <= 5) {
        distribution[rating - 1] = count;
        total += count;
        sum += rating * count;
      }
    }

    const items = await this.reviews.find({
      where: { boardingHouseId: room.boardingHouseId },
      relations: { tenant: true, room: true, contract: true },
      withDeleted: true,
      order: { createdAt: 'DESC' },
      take: PUBLIC_LIMIT,
    });

    return {
      average: total === 0 ? null : Math.round((sum / total) * 10) / 10,
      count: total,
      distribution,
      items: items.map((review) => this.toPublicView(review)),
    };
  }

  // ---------- Tenant ----------

  async listForTenant(user: AuthUser): Promise<TenantReviewView[]> {
    const rows = await this.reviews.find({ where: { tenantId: user.id }, order: { createdAt: 'DESC' } });
    return rows.map((review) => ({
      id: review.id,
      contractId: review.contractId,
      rating: review.rating,
      comment: review.comment,
      landlordReply: review.landlordReply,
      createdAt: review.createdAt.toISOString(),
      updatedAt: review.updatedAt.toISOString(),
    }));
  }

  /** Creates the review of a contract, or edits it if it already exists. */
  async upsert(dto: UpsertReviewDto, user: AuthUser): Promise<TenantReviewView> {
    const contract = await this.contracts.findOne({
      where: { id: dto.contractId, tenantId: user.id },
      relations: { boardingHouse: true, room: true },
      withDeleted: true,
    });
    if (contract === null) {
      throw new NotFoundException('Không tìm thấy hợp đồng');
    }
    const today = todayInVietnam();
    const ended = contract.status === ContractStatus.EXPIRED || contract.status === ContractStatus.TERMINATED;
    const livedLongEnough = contract.status === ContractStatus.ACTIVE && addDays(contract.startDate, MIN_STAY_DAYS) <= today;
    if (!ended && !livedLongEnough) {
      throw new BadRequestException(`Bạn có thể đánh giá sau khi ở được ${MIN_STAY_DAYS} ngày.`);
    }

    const existing = await this.reviews.findOne({ where: { contractId: contract.id } });
    const review =
      existing ??
      this.reviews.create({
        contractId: contract.id,
        boardingHouseId: contract.boardingHouseId,
        roomId: contract.roomId,
        tenantId: user.id,
        landlordReply: null,
        repliedAt: null,
      });
    review.rating = dto.rating;
    review.comment = dto.comment;
    const saved = await this.reviews.save(review);

    if (existing === null) {
      await this.notifications.notify({
        userId: contract.boardingHouse.landlordId,
        type: NotificationType.SYSTEM,
        title: `Đánh giá mới ${dto.rating} sao`,
        body: `Người thuê phòng ${contract.room.code} đã đánh giá ${contract.boardingHouse.name}.`,
        refType: NotificationRefType.BOARDING_HOUSE,
        refId: contract.boardingHouseId,
        email: false,
      });
    }

    return {
      id: saved.id,
      contractId: saved.contractId,
      rating: saved.rating,
      comment: saved.comment,
      landlordReply: saved.landlordReply,
      createdAt: saved.createdAt.toISOString(),
      updatedAt: saved.updatedAt.toISOString(),
    };
  }

  async removeByTenant(id: number, user: AuthUser): Promise<void> {
    const result = await this.reviews.delete({ id, tenantId: user.id });
    if (result.affected === 0) {
      throw new NotFoundException('Không tìm thấy đánh giá');
    }
  }

  // ---------- Landlord ----------

  async listForLandlord(user: AuthUser, query: LandlordReviewsQueryDto): Promise<LandlordReviewView[]> {
    const qb = this.reviews
      .createQueryBuilder('review')
      .innerJoinAndSelect('review.boardingHouse', 'house')
      .innerJoinAndSelect('review.tenant', 'tenant')
      .innerJoinAndSelect('review.room', 'room')
      .innerJoinAndSelect('review.contract', 'contract')
      .withDeleted()
      .orderBy('review.createdAt', 'DESC')
      .take(LANDLORD_LIMIT);
    if (user.role !== UserRole.ADMIN) {
      qb.andWhere('house.landlordId = :landlordId', { landlordId: user.id });
    }
    if (query.boardingHouseId !== undefined) {
      qb.andWhere('house.id = :houseId', { houseId: query.boardingHouseId });
    }
    const rows = await qb.getMany();
    return rows.map((review) => ({
      ...this.toPublicView(review),
      tenantFullName: review.tenant.fullName,
      boardingHouse: { id: review.boardingHouse.id, name: review.boardingHouse.name },
    }));
  }

  async reply(id: number, dto: ReplyReviewDto, user: AuthUser): Promise<LandlordReviewView> {
    const review = await this.reviews.findOne({
      where: { id },
      relations: { boardingHouse: true, tenant: true, room: true, contract: true },
      withDeleted: true,
    });
    if (review === null) {
      throw new NotFoundException('Không tìm thấy đánh giá');
    }
    if (user.role !== UserRole.ADMIN && review.boardingHouse.landlordId !== user.id) {
      throw new ForbiddenException('Bạn không quản lý dãy trọ này');
    }
    review.landlordReply = dto.reply === '' ? null : dto.reply;
    review.repliedAt = dto.reply === '' ? null : new Date();
    await this.reviews.save(review);
    return {
      ...this.toPublicView(review),
      tenantFullName: review.tenant.fullName,
      boardingHouse: { id: review.boardingHouse.id, name: review.boardingHouse.name },
    };
  }

  private toPublicView(review: RoomReview): PublicReviewView {
    return {
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      tenantName: shortName(review.tenant.fullName),
      roomCode: review.room.code,
      stayedFrom: review.contract.startDate.slice(0, 7),
      createdAt: review.createdAt.toISOString(),
      landlordReply: review.landlordReply,
      repliedAt: review.repliedAt?.toISOString() ?? null,
    };
  }
}
