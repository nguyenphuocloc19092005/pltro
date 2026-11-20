import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { BoardingHouse, Contract, RefreshToken, Room, User } from '../../database/entities';
import { ContractStatus, ListingStatus, NotificationType, RoomStatus, UserRole } from '../../database/enums';
import { NotificationsService } from '../notifications/notifications.service';
import type { AdminUsersQueryDto } from './dto/admin.dto';

export interface AdminUserView {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  signInMethod: 'password' | 'google' | 'both';
  landlordVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  /** Landlords: number of houses. Tenants: number of active contracts. */
  activityCount: number;
}

export interface AdminUserPage {
  items: AdminUserView[];
  total: number;
  page: number;
  limit: number;
}

export interface AdminOverview {
  users: { tenants: number; landlords: number; admins: number; locked: number; newLast7Days: number };
  listings: { pending: number; approved: number; rejected: number };
  rooms: { total: number; available: number; occupied: number };
  activeContracts: number;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(BoardingHouse) private readonly houses: Repository<BoardingHouse>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(Contract) private readonly contracts: Repository<Contract>,
    @InjectRepository(RefreshToken) private readonly refreshTokens: Repository<RefreshToken>,
    private readonly notifications: NotificationsService,
  ) {}

  async overview(): Promise<AdminOverview> {
    const [roleRows, locked, newUsers, listingRows, roomRows, activeContracts] = await Promise.all([
      this.users
        .createQueryBuilder('user')
        .select('user.role', 'role')
        .addSelect('COUNT(*)', 'total')
        .groupBy('user.role')
        .getRawMany<{ role: UserRole; total: string }>(),
      this.users.count({ where: { isActive: false } }),
      this.users
        .createQueryBuilder('user')
        .where('user.createdAt >= :since', { since: new Date(Date.now() - WEEK_MS) })
        .getCount(),
      this.houses
        .createQueryBuilder('house')
        .select('house.listingStatus', 'status')
        .addSelect('COUNT(*)', 'total')
        .groupBy('house.listingStatus')
        .getRawMany<{ status: ListingStatus; total: string }>(),
      this.rooms
        .createQueryBuilder('room')
        .select('room.status', 'status')
        .addSelect('COUNT(*)', 'total')
        .groupBy('room.status')
        .getRawMany<{ status: RoomStatus; total: string }>(),
      this.contracts.count({ where: { status: ContractStatus.ACTIVE } }),
    ]);

    const byRole = (role: UserRole): number => Number(roleRows.find((row) => row.role === role)?.total ?? 0);
    const byListing = (status: ListingStatus): number => Number(listingRows.find((row) => row.status === status)?.total ?? 0);
    const byRoom = (status: RoomStatus): number => Number(roomRows.find((row) => row.status === status)?.total ?? 0);

    return {
      users: {
        tenants: byRole(UserRole.TENANT),
        landlords: byRole(UserRole.LANDLORD),
        admins: byRole(UserRole.ADMIN),
        locked,
        newLast7Days: newUsers,
      },
      listings: {
        pending: byListing(ListingStatus.PENDING),
        approved: byListing(ListingStatus.APPROVED),
        rejected: byListing(ListingStatus.REJECTED),
      },
      rooms: {
        total: roomRows.reduce((sum, row) => sum + Number(row.total), 0),
        available: byRoom(RoomStatus.AVAILABLE),
        occupied: byRoom(RoomStatus.OCCUPIED),
      },
      activeContracts,
    };
  }

  async list(query: AdminUsersQueryDto): Promise<AdminUserPage> {
    // passwordHash is select:false; it is loaded only to tell password vs Google accounts apart and never returned.
    const qb = this.users.createQueryBuilder('user').addSelect('user.passwordHash');
    if (query.role !== undefined) {
      qb.andWhere('user.role = :role', { role: query.role });
    }
    if (query.status !== undefined) {
      qb.andWhere('user.isActive = :active', { active: query.status === 'active' });
    }
    if (query.q !== undefined && query.q !== '') {
      const keyword = `%${query.q.replace(/[%_]/g, '')}%`;
      qb.andWhere('(user.email LIKE :keyword OR user.fullName LIKE :keyword OR user.phone LIKE :keyword)', { keyword });
    }
    const [users, total] = await qb
      .orderBy('user.createdAt', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    const activity = await this.activityCounts(users);
    return {
      items: users.map((user) => this.toView(user, activity.get(user.id) ?? 0)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  /** Locks the account and ends every session: refresh tokens are revoked and JwtStrategy rejects inactive users. */
  async setActive(id: number, active: boolean, admin: AuthUser): Promise<AdminUserView> {
    const user = await this.findTarget(id, admin);
    if (user.isActive === active) {
      return this.single(user);
    }
    await this.users.update({ id }, { isActive: active });
    if (!active) {
      await this.refreshTokens.update({ userId: id, revokedAt: IsNull() }, { revokedAt: new Date() });
    }
    return this.single({ ...user, isActive: active } as User);
  }

  async setLandlordVerified(id: number, verified: boolean, admin: AuthUser): Promise<AdminUserView> {
    const user = await this.findTarget(id, admin);
    if (user.role !== UserRole.LANDLORD) {
      throw new BadRequestException('Chỉ xác minh được tài khoản chủ trọ');
    }
    const verifiedAt = verified ? (user.landlordVerifiedAt ?? new Date()) : null;
    await this.users.update({ id }, { landlordVerifiedAt: verifiedAt });
    if (verified && user.landlordVerifiedAt === null) {
      await this.notifications.notify({
        userId: id,
        type: NotificationType.SYSTEM,
        title: 'Tài khoản chủ trọ đã được xác minh',
        body: 'Tin đăng của bạn sẽ hiển thị huy hiệu "Đã xác minh" để người thuê yên tâm hơn.',
      });
    }
    return this.single({ ...user, landlordVerifiedAt: verifiedAt } as User);
  }

  private async findTarget(id: number, admin: AuthUser): Promise<User> {
    if (id === admin.id) {
      throw new BadRequestException('Không thể tự thay đổi tài khoản của chính mình');
    }
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .getOne();
    if (user === null) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
    if (user.role === UserRole.ADMIN) {
      throw new BadRequestException('Không thể thay đổi tài khoản admin khác');
    }
    return user;
  }

  private async single(user: User): Promise<AdminUserView> {
    const activity = await this.activityCounts([user]);
    return this.toView(user, activity.get(user.id) ?? 0);
  }

  private async activityCounts(users: User[]): Promise<Map<number, number>> {
    const result = new Map<number, number>();
    const landlordIds = users.filter((user) => user.role === UserRole.LANDLORD).map((user) => user.id);
    const tenantIds = users.filter((user) => user.role === UserRole.TENANT).map((user) => user.id);

    if (landlordIds.length > 0) {
      const rows = await this.houses
        .createQueryBuilder('house')
        .where({ landlordId: In(landlordIds) })
        .select('house.landlordId', 'userId')
        .addSelect('COUNT(*)', 'total')
        .groupBy('house.landlordId')
        .getRawMany<{ userId: string | number; total: string }>();
      rows.forEach((row) => result.set(Number(row.userId), Number(row.total)));
    }
    if (tenantIds.length > 0) {
      const rows = await this.contracts
        .createQueryBuilder('contract')
        .where({ tenantId: In(tenantIds), status: ContractStatus.ACTIVE })
        .select('contract.tenantId', 'userId')
        .addSelect('COUNT(*)', 'total')
        .groupBy('contract.tenantId')
        .getRawMany<{ userId: string | number; total: string }>();
      rows.forEach((row) => result.set(Number(row.userId), Number(row.total)));
    }
    return result;
  }

  private toView(user: User, activityCount: number): AdminUserView {
    const hasPassword = user.passwordHash !== null;
    const hasGoogle = user.googleId !== null;
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      signInMethod: hasPassword && hasGoogle ? 'both' : hasGoogle ? 'google' : 'password',
      landlordVerified: user.landlordVerifiedAt !== null,
      createdAt: user.createdAt.toISOString(),
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      activityCount,
    };
  }
}
