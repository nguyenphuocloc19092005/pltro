import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { FavoriteRoom, Room } from '../../database/entities';
import { ListingStatus } from '../../database/enums';
import { PublicRoomsService, type SavedRoomView } from '../properties/public-rooms.service';

const MAX_FAVORITES = 200;

/** Tenant's saved rooms ("Phòng yêu thích"). */
@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(FavoriteRoom) private readonly favorites: Repository<FavoriteRoom>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    private readonly publicRooms: PublicRoomsService,
  ) {}

  async ids(user: AuthUser): Promise<number[]> {
    const rows = await this.favorites.find({
      where: { userId: user.id },
      select: { roomId: true },
      order: { createdAt: 'DESC' },
    });
    return rows.map((row) => row.roomId);
  }

  async list(user: AuthUser): Promise<SavedRoomView[]> {
    return this.publicRooms.listByIds(await this.ids(user));
  }

  /** Idempotent: saving twice is not an error. */
  async add(roomId: number, user: AuthUser): Promise<void> {
    const room = await this.rooms.findOne({ where: { id: roomId }, relations: { boardingHouse: true } });
    if (room === null || room.boardingHouse.listingStatus !== ListingStatus.APPROVED) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    const count = await this.favorites.count({ where: { userId: user.id } });
    if (count >= MAX_FAVORITES) {
      throw new BadRequestException(`Bạn chỉ lưu được tối đa ${MAX_FAVORITES} phòng. Hãy bỏ bớt phòng cũ.`);
    }
    await this.favorites
      .createQueryBuilder()
      .insert()
      .into(FavoriteRoom)
      .values({ userId: user.id, roomId })
      .orIgnore()
      .execute();
  }

  async remove(roomId: number, user: AuthUser): Promise<void> {
    await this.favorites.delete({ userId: user.id, roomId });
  }
}
