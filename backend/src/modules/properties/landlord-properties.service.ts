import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, QueryFailedError, Repository } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { BoardingHouse, Contract, Room, ServiceFee } from '../../database/entities';
import {
  ChargeType,
  ContractStatus,
  ListingStatus,
  RoomStatus,
  UserRole,
  UtilityType,
} from '../../database/enums';
import type {
  CreateBoardingHouseDto,
  CreateRoomDto,
  CreateServiceFeeDto,
  UpdateBoardingHouseDto,
  UpdateRoomDto,
  UpdateServiceFeeDto,
} from './dto/properties.dto';

export interface RoomCounts {
  total: number;
  available: number;
  deposited: number;
  occupied: number;
  maintenance: number;
}

export interface BoardingHouseSummary {
  id: number;
  name: string;
  addressLine: string;
  wardName: string;
  provinceName: string;
  listingStatus: ListingStatus;
  rejectReason: string | null;
  rooms: RoomCounts;
  minPrice: number | null;
  createdAt: string;
}

export interface BoardingHouseDetail {
  house: BoardingHouse;
  serviceFees: ServiceFee[];
  rooms: Room[];
}

/** Statuses a landlord can move a listing from when submitting it for review. */
const SUBMITTABLE: ListingStatus[] = [ListingStatus.DRAFT, ListingStatus.REJECTED, ListingStatus.HIDDEN];
const LOCKED_ROOM_STATUSES: RoomStatus[] = [RoomStatus.DEPOSITED, RoomStatus.OCCUPIED];

function isDuplicateKey(error: unknown): boolean {
  return error instanceof QueryFailedError && 'code' in error.driverError && error.driverError.code === 'ER_DUP_ENTRY';
}

const emptyCounts = (): RoomCounts => ({ total: 0, available: 0, deposited: 0, occupied: 0, maintenance: 0 });

@Injectable()
export class LandlordPropertiesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(BoardingHouse) private readonly houses: Repository<BoardingHouse>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(ServiceFee) private readonly fees: Repository<ServiceFee>,
    @InjectRepository(Contract) private readonly contracts: Repository<Contract>,
    private readonly config: ConfigService,
  ) {}

  // ---------------------------------------------------------------- boarding houses

  async listHouses(user: AuthUser): Promise<BoardingHouseSummary[]> {
    const houses = await this.houses.find({
      where: user.role === UserRole.ADMIN ? {} : { landlordId: user.id },
      order: { createdAt: 'DESC' },
    });
    if (houses.length === 0) {
      return [];
    }

    const rows = await this.rooms
      .createQueryBuilder('room')
      .select('room.boardingHouseId', 'houseId')
      .addSelect('room.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('MIN(room.basePrice)', 'minPrice')
      .where('room.boardingHouseId IN (:...ids)', { ids: houses.map((house) => house.id) })
      .groupBy('room.boardingHouseId')
      .addGroupBy('room.status')
      .getRawMany<{ houseId: number | string; status: RoomStatus; count: number | string; minPrice: number | string }>();

    const counts = new Map<number, RoomCounts>();
    const minPrices = new Map<number, number>();
    for (const row of rows) {
      const houseId = Number(row.houseId);
      const count = Number(row.count);
      const bucket = counts.get(houseId) ?? emptyCounts();
      bucket.total += count;
      if (row.status === RoomStatus.AVAILABLE) bucket.available += count;
      if (row.status === RoomStatus.DEPOSITED) bucket.deposited += count;
      if (row.status === RoomStatus.OCCUPIED) bucket.occupied += count;
      if (row.status === RoomStatus.MAINTENANCE) bucket.maintenance += count;
      counts.set(houseId, bucket);
      const price = Number(row.minPrice);
      minPrices.set(houseId, Math.min(minPrices.get(houseId) ?? price, price));
    }

    return houses.map((house) => ({
      id: house.id,
      name: house.name,
      addressLine: house.addressLine,
      wardName: house.wardName,
      provinceName: house.provinceName,
      listingStatus: house.listingStatus,
      rejectReason: house.rejectReason,
      rooms: counts.get(house.id) ?? emptyCounts(),
      minPrice: minPrices.get(house.id) ?? null,
      createdAt: house.createdAt.toISOString(),
    }));
  }

  async getHouseDetail(houseId: number, user: AuthUser): Promise<BoardingHouseDetail> {
    const house = await this.getOwnedHouse(houseId, user);
    const [serviceFees, rooms] = await Promise.all([
      this.fees.find({ where: { boardingHouseId: house.id }, order: { id: 'ASC' } }),
      this.rooms.find({ where: { boardingHouseId: house.id }, order: { floor: 'ASC', code: 'ASC' } }),
    ]);
    return { house, serviceFees, rooms };
  }

  async createHouse(dto: CreateBoardingHouseDto, user: AuthUser): Promise<BoardingHouse> {
    if (user.role !== UserRole.LANDLORD) {
      throw new ForbiddenException('Chỉ tài khoản chủ trọ mới tạo được dãy trọ');
    }
    try {
      return await this.dataSource.transaction(async (manager) => {
        const house = await manager.save(
          manager.create(BoardingHouse, {
            landlordId: user.id,
            name: dto.name,
            description: dto.description ?? null,
            addressLine: dto.addressLine,
            wardName: dto.wardName,
            provinceName: dto.provinceName,
            provinceCode: null,
            wardCode: null,
            latitude: dto.latitude,
            longitude: dto.longitude,
            billingDay: dto.billingDay ?? 5,
            paymentDueDays: dto.paymentDueDays ?? 5,
            rules: dto.rules ?? null,
            payoutBankBin: dto.payoutBankBin ?? null,
            payoutAccountNo: dto.payoutAccountNo ?? null,
            payoutAccountName: dto.payoutAccountName ?? null,
            listingStatus: ListingStatus.DRAFT,
            rejectReason: null,
            approvedAt: null,
          }),
        );
        // Typical Vietnamese price list so the landlord only has to adjust the numbers.
        await manager.save(
          manager.create(ServiceFee, [
            { boardingHouseId: house.id, name: 'Tiền điện', chargeType: ChargeType.METERED, utilityType: UtilityType.ELECTRICITY, unitPrice: 3500, unit: 'kWh', isActive: true },
            { boardingHouseId: house.id, name: 'Tiền nước', chargeType: ChargeType.PER_PERSON, utilityType: null, unitPrice: 100000, unit: 'người', isActive: true },
            { boardingHouseId: house.id, name: 'Wifi', chargeType: ChargeType.PER_ROOM, utilityType: null, unitPrice: 100000, unit: 'phòng', isActive: true },
            { boardingHouseId: house.id, name: 'Rác', chargeType: ChargeType.PER_ROOM, utilityType: null, unitPrice: 20000, unit: 'phòng', isActive: true },
          ]),
        );
        return house;
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('Bạn đã có dãy trọ trùng tên này');
      }
      throw error;
    }
  }

  async updateHouse(houseId: number, dto: UpdateBoardingHouseDto, user: AuthUser): Promise<BoardingHouse> {
    const house = await this.getOwnedHouse(houseId, user);
    if (dto.name !== undefined) {
      house.name = dto.name;
    }
    if (dto.description !== undefined) {
      house.description = dto.description ?? null;
    }
    if (dto.addressLine !== undefined) {
      house.addressLine = dto.addressLine;
    }
    if (dto.wardName !== undefined) {
      house.wardName = dto.wardName;
    }
    if (dto.provinceName !== undefined) {
      house.provinceName = dto.provinceName;
    }
    if (dto.latitude !== undefined) {
      house.latitude = dto.latitude;
    }
    if (dto.longitude !== undefined) {
      house.longitude = dto.longitude;
    }
    if (dto.billingDay !== undefined) {
      house.billingDay = dto.billingDay;
    }
    if (dto.paymentDueDays !== undefined) {
      house.paymentDueDays = dto.paymentDueDays;
    }
    if (dto.rules !== undefined) {
      house.rules = dto.rules ?? null;
    }
    if (dto.payoutBankBin !== undefined) {
      house.payoutBankBin = dto.payoutBankBin ?? null;
    }
    if (dto.payoutAccountNo !== undefined) {
      house.payoutAccountNo = dto.payoutAccountNo ?? null;
    }
    if (dto.payoutAccountName !== undefined) {
      house.payoutAccountName = dto.payoutAccountName ?? null;
    }
    try {
      return await this.houses.save(house);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('Bạn đã có dãy trọ trùng tên này');
      }
      throw error;
    }
  }

  async deleteHouse(houseId: number, user: AuthUser): Promise<void> {
    const house = await this.getOwnedHouse(houseId, user);
    const lockedRooms = await this.rooms.count({ where: { boardingHouseId: house.id, status: In(LOCKED_ROOM_STATUSES) } });
    if (lockedRooms > 0) {
      throw new BadRequestException(`Còn ${lockedRooms} phòng đang được thuê hoặc đã cọc, chưa thể xóa dãy trọ`);
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.softDelete(Room, { boardingHouseId: house.id });
      await manager.softDelete(BoardingHouse, { id: house.id });
    });
  }

  /** Sends the listing to admin review (or publishes directly when AUTO_APPROVE_LISTINGS=true, for local testing). */
  async submitListing(houseId: number, user: AuthUser): Promise<BoardingHouse> {
    const house = await this.getOwnedHouse(houseId, user);
    if (!SUBMITTABLE.includes(house.listingStatus)) {
      throw new BadRequestException('Tin đăng đang chờ duyệt hoặc đang hiển thị');
    }
    const roomCount = await this.rooms.count({ where: { boardingHouseId: house.id } });
    if (roomCount === 0) {
      throw new BadRequestException('Thêm ít nhất 1 phòng trước khi đăng tin');
    }

    const autoApprove = this.config.get<string>('AUTO_APPROVE_LISTINGS') === 'true';
    // A listing that was approved before and only hidden by its owner goes back online without review.
    const reShow = house.listingStatus === ListingStatus.HIDDEN && house.approvedAt !== null;
    if (autoApprove || reShow) {
      house.listingStatus = ListingStatus.APPROVED;
      house.approvedAt = house.approvedAt ?? new Date();
    } else {
      house.listingStatus = ListingStatus.PENDING;
    }
    house.rejectReason = null;
    return this.houses.save(house);
  }

  async hideListing(houseId: number, user: AuthUser): Promise<BoardingHouse> {
    const house = await this.getOwnedHouse(houseId, user);
    if (house.listingStatus !== ListingStatus.APPROVED && house.listingStatus !== ListingStatus.PENDING) {
      throw new BadRequestException('Tin đăng không ở trạng thái hiển thị hoặc chờ duyệt');
    }
    house.listingStatus = ListingStatus.HIDDEN;
    return this.houses.save(house);
  }

  // Admin moderation lives in modules/admin/admin-listings.service.ts.

  // ---------------------------------------------------------------- service fees

  async createServiceFee(houseId: number, dto: CreateServiceFeeDto, user: AuthUser): Promise<ServiceFee> {
    const house = await this.getOwnedHouse(houseId, user);
    try {
      return await this.fees.save(
        this.fees.create({
          boardingHouseId: house.id,
          name: dto.name,
          chargeType: dto.chargeType,
          utilityType: dto.chargeType === ChargeType.METERED ? (dto.utilityType ?? null) : null,
          unitPrice: dto.unitPrice,
          unit: dto.unit,
          isActive: dto.isActive ?? true,
        }),
      );
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('Dãy trọ đã có phí dịch vụ trùng tên');
      }
      throw error;
    }
  }

  async updateServiceFee(feeId: number, dto: UpdateServiceFeeDto, user: AuthUser): Promise<ServiceFee> {
    const fee = await this.getOwnedFee(feeId, user);
    const chargeType = dto.chargeType ?? fee.chargeType;
    fee.name = dto.name ?? fee.name;
    fee.chargeType = chargeType;
    fee.utilityType = chargeType === ChargeType.METERED ? (dto.utilityType ?? fee.utilityType) : null;
    if (chargeType === ChargeType.METERED && fee.utilityType === null) {
      throw new BadRequestException('Phí tính theo đồng hồ phải chọn Điện hoặc Nước');
    }
    fee.unitPrice = dto.unitPrice ?? fee.unitPrice;
    fee.unit = dto.unit ?? fee.unit;
    fee.isActive = dto.isActive ?? fee.isActive;
    try {
      // Existing contracts keep their own price snapshot, so changing a price only affects new contracts.
      return await this.fees.save(fee);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('Dãy trọ đã có phí dịch vụ trùng tên');
      }
      throw error;
    }
  }

  async deleteServiceFee(feeId: number, user: AuthUser): Promise<void> {
    const fee = await this.getOwnedFee(feeId, user);
    await this.fees.delete({ id: fee.id });
  }

  // ---------------------------------------------------------------- rooms

  async createRoom(houseId: number, dto: CreateRoomDto, user: AuthUser): Promise<Room> {
    const house = await this.getOwnedHouse(houseId, user);
    try {
      return await this.rooms.save(
        this.rooms.create({
          boardingHouseId: house.id,
          code: dto.code,
          floor: dto.floor,
          areaM2: dto.areaM2,
          basePrice: dto.basePrice,
          defaultDeposit: dto.defaultDeposit,
          maxOccupants: dto.maxOccupants,
          amenities: dto.amenities,
          imageUrls: dto.imageUrls ?? [],
          status: dto.status ?? RoomStatus.AVAILABLE,
        }),
      );
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException(`Mã phòng ${dto.code} đã tồn tại trong dãy trọ (kể cả phòng đã xóa)`);
      }
      throw error;
    }
  }

  async updateRoom(roomId: number, dto: UpdateRoomDto, user: AuthUser): Promise<Room> {
    const room = await this.getOwnedRoom(roomId, user);
    if (dto.status !== undefined && dto.status !== room.status && LOCKED_ROOM_STATUSES.includes(room.status)) {
      throw new BadRequestException('Phòng đang được thuê hoặc đã cọc, không thể đổi trạng thái thủ công');
    }
    room.code = dto.code ?? room.code;
    room.floor = dto.floor ?? room.floor;
    room.areaM2 = dto.areaM2 ?? room.areaM2;
    room.basePrice = dto.basePrice ?? room.basePrice;
    room.defaultDeposit = dto.defaultDeposit ?? room.defaultDeposit;
    room.maxOccupants = dto.maxOccupants ?? room.maxOccupants;
    room.amenities = dto.amenities ?? room.amenities;
    room.imageUrls = dto.imageUrls ?? room.imageUrls;
    room.status = dto.status ?? room.status;
    try {
      return await this.rooms.save(room);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException(`Mã phòng ${room.code} đã tồn tại trong dãy trọ`);
      }
      throw error;
    }
  }

  async deleteRoom(roomId: number, user: AuthUser): Promise<void> {
    const room = await this.getOwnedRoom(roomId, user);
    if (LOCKED_ROOM_STATUSES.includes(room.status)) {
      throw new BadRequestException('Phòng đang được thuê hoặc đã cọc, chưa thể xóa');
    }
    const activeContract = await this.contracts.exists({ where: { roomId: room.id, status: ContractStatus.ACTIVE } });
    if (activeContract) {
      throw new BadRequestException('Phòng còn hợp đồng đang hiệu lực, chưa thể xóa');
    }
    await this.rooms.softDelete({ id: room.id });
  }

  // ---------------------------------------------------------------- ownership helpers

  /** Landlords only see their own houses; a foreign id answers 404 so ids cannot be probed. */
  private async getOwnedHouse(houseId: number, user: AuthUser): Promise<BoardingHouse> {
    const house = await this.houses.findOne({ where: { id: houseId } });
    if (house === null || (user.role !== UserRole.ADMIN && house.landlordId !== user.id)) {
      throw new NotFoundException('Không tìm thấy dãy trọ');
    }
    return house;
  }

  private async getOwnedRoom(roomId: number, user: AuthUser): Promise<Room> {
    const room = await this.rooms.findOne({ where: { id: roomId }, relations: { boardingHouse: true } });
    if (room === null || (user.role !== UserRole.ADMIN && room.boardingHouse.landlordId !== user.id)) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    return room;
  }

  private async getOwnedFee(feeId: number, user: AuthUser): Promise<ServiceFee> {
    const fee = await this.fees.findOne({ where: { id: feeId }, relations: { boardingHouse: true } });
    if (fee === null || (user.role !== UserRole.ADMIN && fee.boardingHouse.landlordId !== user.id)) {
      throw new NotFoundException('Không tìm thấy phí dịch vụ');
    }
    return fee;
  }
}
