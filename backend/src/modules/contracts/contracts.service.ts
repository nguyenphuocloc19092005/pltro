import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, QueryFailedError, Repository } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { formatDateVi } from '../../common/utils/date.util';
import type { ContractOccupant, ContractServiceSnapshot } from '../../database/entities/contract.entity';
import { Contract, Room, ServiceFee, User } from '../../database/entities';
import {
  ContractStatus,
  DepositStatus,
  NotificationRefType,
  NotificationType,
  RoomStatus,
  UserRole,
} from '../../database/enums';
import { IdentityService } from '../identity/identity.service';
import { NotificationsService } from '../notifications/notifications.service';
import type {
  CreateContractDto,
  ExtendContractDto,
  ListContractsQueryDto,
  TerminateContractDto,
} from './dto/contracts.dto';

export interface TenantSummary {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  /** Only on tenant lookup: CCCD number + both photos submitted (required to create or activate a contract). */
  identityComplete?: boolean;
}

const IDENTITY_REQUIRED_MESSAGE =
  'Người thuê chưa cập nhật CCCD (số CCCD và ảnh 2 mặt). Nhắc người thuê vào Tài khoản → CCCD để bổ sung rồi thử lại.';

export interface ContractView {
  id: number;
  code: string;
  status: ContractStatus;
  roomId: number;
  roomCode: string;
  houseId: number;
  houseName: string;
  houseAddress: string;
  /** Landlord contact, shown on the tenant's contract page. Null when the query did not load it. */
  landlord: { fullName: string; phone: string | null; email: string } | null;
  tenant: TenantSummary;
  startDate: string;
  endDate: string;
  monthlyRent: number;
  depositAmount: number;
  depositStatus: DepositStatus;
  depositRefunded: number;
  occupantCount: number;
  occupants: ContractOccupant[];
  serviceSnapshot: ContractServiceSnapshot[];
  initElectricIndex: number;
  initWaterIndex: number;
  signedAt: string | null;
  terminatedAt: string | null;
  terminationNote: string | null;
}

/** Rooms that can receive a new contract. DEPOSITED = someone paid a holding deposit for it. */
const CONTRACTABLE_ROOM_STATUSES: RoomStatus[] = [RoomStatus.AVAILABLE, RoomStatus.DEPOSITED];

function isDuplicateKey(error: unknown): boolean {
  return error instanceof QueryFailedError && 'code' in error.driverError && error.driverError.code === 'ER_DUP_ENTRY';
}

function normalizePhone(value: string): string {
  const compact = value.replace(/[\s.-]/g, '');
  return compact.startsWith('0') ? `+84${compact.slice(1)}` : compact;
}

@Injectable()
export class ContractsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Contract) private readonly contracts: Repository<Contract>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly notifications: NotificationsService,
    private readonly identity: IdentityService,
  ) {}

  /** Exact match only (no partial search) so landlords cannot browse the user base. */
  async lookupTenant(query: string): Promise<TenantSummary> {
    const value = query.trim();
    const where = value.includes('@') ? { email: value.toLowerCase() } : { phone: normalizePhone(value) };
    const user = await this.users.findOne({ where: { ...where, role: UserRole.TENANT, isActive: true } });
    if (user === null) {
      throw new NotFoundException('Không tìm thấy người thuê. Người thuê cần đăng ký tài khoản PLtro trước.');
    }
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      identityComplete: await this.identity.isComplete(user.id),
    };
  }

  async list(user: AuthUser, query: ListContractsQueryDto): Promise<ContractView[]> {
    const qb = this.contracts
      .createQueryBuilder('contract')
      .innerJoinAndSelect('contract.room', 'room')
      .innerJoinAndSelect('contract.boardingHouse', 'house')
      .innerJoinAndSelect('house.landlord', 'landlord')
      .innerJoinAndSelect('contract.tenant', 'tenant')
      .orderBy('contract.status', 'ASC')
      .addOrderBy('contract.endDate', 'ASC');

    if (user.role === UserRole.LANDLORD) {
      qb.where('house.landlordId = :userId', { userId: user.id });
    } else if (user.role === UserRole.TENANT) {
      qb.where('contract.tenantId = :userId', { userId: user.id }).andWhere('contract.status != :draft', {
        draft: ContractStatus.DRAFT,
      });
    }
    if (query.houseId !== undefined) {
      qb.andWhere('contract.boardingHouseId = :houseId', { houseId: query.houseId });
    }
    if (query.status !== undefined) {
      qb.andWhere('contract.status = :status', { status: query.status });
    }
    return (await qb.getMany()).map((contract) => this.toView(contract));
  }

  async get(contractId: number, user: AuthUser): Promise<ContractView> {
    return this.toView(await this.getAccessible(contractId, user));
  }

  async create(dto: CreateContractDto, user: AuthUser): Promise<ContractView> {
    if (dto.endDate <= dto.startDate) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }
    const tenant = await this.users.findOne({ where: { id: dto.tenantId, role: UserRole.TENANT, isActive: true } });
    if (tenant === null) {
      throw new BadRequestException('Người thuê không hợp lệ');
    }
    if (!(await this.identity.isComplete(tenant.id))) {
      throw new BadRequestException(IDENTITY_REQUIRED_MESSAGE);
    }

    let contractId: number;
    try {
      contractId = await this.dataSource.transaction(async (manager) => {
        const room = await this.lockOwnedRoom(manager, dto.roomId, user);
        if (!CONTRACTABLE_ROOM_STATUSES.includes(room.status)) {
          throw new ConflictException(`Phòng ${room.code} đang ${room.status === RoomStatus.OCCUPIED ? 'có người thuê' : 'sửa chữa'}`);
        }
        if (dto.occupantCount > room.maxOccupants) {
          throw new BadRequestException(`Phòng ${room.code} chỉ ở tối đa ${room.maxOccupants} người`);
        }

        // Freeze today's prices: later changes to the price list never affect this contract.
        const fees = await manager.find(ServiceFee, { where: { boardingHouseId: room.boardingHouseId, isActive: true } });
        const snapshot: ContractServiceSnapshot[] = fees.map((fee) => ({
          serviceFeeId: fee.id,
          name: fee.name,
          chargeType: fee.chargeType,
          utilityType: fee.utilityType,
          unitPrice: fee.unitPrice,
          unit: fee.unit,
          quantity: 1,
        }));

        const contract = await manager.save(
          manager.create(Contract, {
            code: `HD${dto.startDate.replace(/-/g, '').slice(2)}-${room.code.replace(/[^A-Za-z0-9]/g, '')}-${randomInt(1000, 9999)}`,
            roomId: room.id,
            boardingHouseId: room.boardingHouseId,
            tenantId: tenant.id,
            reservationId: null,
            startDate: dto.startDate,
            endDate: dto.endDate,
            monthlyRent: dto.monthlyRent,
            depositAmount: dto.depositAmount,
            depositStatus: DepositStatus.HELD,
            depositRefunded: 0,
            occupantCount: dto.occupantCount,
            occupants: (dto.occupants ?? []).map((occupant) => ({
              fullName: occupant.fullName,
              phone: occupant.phone ?? null,
              citizenIdEncrypted: null,
              residenceRegistered: false,
            })),
            serviceSnapshot: snapshot,
            initElectricIndex: dto.initElectricIndex,
            initWaterIndex: dto.initWaterIndex,
            status: dto.activate ? ContractStatus.ACTIVE : ContractStatus.DRAFT,
            signedAt: dto.activate ? new Date() : null,
            terminatedAt: null,
            terminationNote: null,
            pdfUrl: null,
          }),
        );
        if (dto.activate) {
          await manager.update(Room, { id: room.id }, { status: RoomStatus.OCCUPIED });
        }
        return contract.id;
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('Phòng này đã có hợp đồng đang hiệu lực');
      }
      throw error;
    }

    const view = await this.get(contractId, user);
    if (dto.activate) {
      await this.notifyActivated(view);
    }
    return view;
  }

  async activate(contractId: number, user: AuthUser): Promise<ContractView> {
    // Drafts created before CCCD became mandatory must also satisfy it before going live.
    const draft = await this.contracts.findOne({ where: { id: contractId }, select: { id: true, tenantId: true } });
    if (draft !== null && !(await this.identity.isComplete(draft.tenantId))) {
      throw new BadRequestException(IDENTITY_REQUIRED_MESSAGE);
    }
    try {
      await this.dataSource.transaction(async (manager) => {
        const contract = await this.lockOwnedContract(manager, contractId, user);
        if (contract.status !== ContractStatus.DRAFT) {
          throw new BadRequestException('Chỉ kích hoạt được hợp đồng nháp');
        }
        const room = await this.lockOwnedRoom(manager, contract.roomId, user);
        if (!CONTRACTABLE_ROOM_STATUSES.includes(room.status)) {
          throw new ConflictException(`Phòng ${room.code} hiện không còn trống`);
        }
        await manager.update(Contract, { id: contract.id }, { status: ContractStatus.ACTIVE, signedAt: new Date() });
        await manager.update(Room, { id: room.id }, { status: RoomStatus.OCCUPIED });
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('Phòng này đã có hợp đồng đang hiệu lực');
      }
      throw error;
    }
    const view = await this.get(contractId, user);
    await this.notifyActivated(view);
    return view;
  }

  async extend(contractId: number, dto: ExtendContractDto, user: AuthUser): Promise<ContractView> {
    const contract = await this.getAccessible(contractId, user);
    if (contract.status !== ContractStatus.ACTIVE && contract.status !== ContractStatus.EXPIRED) {
      throw new BadRequestException('Chỉ gia hạn được hợp đồng đang hiệu lực hoặc vừa hết hạn');
    }
    if (dto.endDate <= contract.endDate) {
      throw new BadRequestException('Ngày kết thúc mới phải sau ngày kết thúc hiện tại');
    }
    try {
      await this.contracts.update({ id: contract.id }, { endDate: dto.endDate, status: ContractStatus.ACTIVE });
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('Phòng đã có hợp đồng khác đang hiệu lực');
      }
      throw error;
    }
    const view = await this.get(contractId, user);
    await this.notifications.notify({
      userId: view.tenant.id,
      type: NotificationType.SYSTEM,
      title: `Hợp đồng phòng ${view.roomCode} đã được gia hạn`,
      body: `Hợp đồng ${view.code} kéo dài đến ngày ${formatDateVi(view.endDate)}.`,
      refType: NotificationRefType.CONTRACT,
      refId: view.id,
    });
    return view;
  }

  /** Move-out: closes the contract, settles the deposit and frees the room. */
  async terminate(contractId: number, dto: TerminateContractDto, user: AuthUser): Promise<ContractView> {
    await this.dataSource.transaction(async (manager) => {
      const contract = await this.lockOwnedContract(manager, contractId, user);
      if (contract.status !== ContractStatus.ACTIVE && contract.status !== ContractStatus.EXPIRED) {
        throw new BadRequestException('Hợp đồng không ở trạng thái đang hiệu lực');
      }
      if (dto.depositRefunded > contract.depositAmount) {
        throw new BadRequestException('Số tiền hoàn cọc lớn hơn tiền cọc');
      }
      if (dto.terminatedOn < contract.startDate) {
        throw new BadRequestException('Ngày trả phòng không được trước ngày bắt đầu hợp đồng');
      }
      const depositStatus =
        dto.depositRefunded === contract.depositAmount
          ? DepositStatus.REFUNDED
          : dto.depositRefunded === 0
            ? DepositStatus.FORFEITED
            : DepositStatus.PARTIALLY_REFUNDED;

      await manager.update(
        Contract,
        { id: contract.id },
        {
          status: ContractStatus.TERMINATED,
          terminatedAt: new Date(`${dto.terminatedOn}T12:00:00+07:00`),
          terminationNote: dto.note ?? null,
          depositRefunded: dto.depositRefunded,
          depositStatus,
        },
      );
      await manager.update(Room, { id: contract.roomId }, { status: RoomStatus.AVAILABLE });
    });

    const view = await this.get(contractId, user);
    await this.notifications.notify({
      userId: view.tenant.id,
      type: NotificationType.SYSTEM,
      title: `Đã thanh lý hợp đồng phòng ${view.roomCode}`,
      body: `Tiền cọc hoàn lại: ${new Intl.NumberFormat('vi-VN').format(view.depositRefunded)} ₫.`,
      refType: NotificationRefType.CONTRACT,
      refId: view.id,
    });
    return view;
  }

  // ---------------------------------------------------------------- helpers

  private async notifyActivated(view: ContractView): Promise<void> {
    await this.notifications.notify({
      userId: view.tenant.id,
      type: NotificationType.SYSTEM,
      title: `Hợp đồng phòng ${view.roomCode} đã có hiệu lực`,
      body: `${view.houseName}, từ ${formatDateVi(view.startDate)} đến ${formatDateVi(view.endDate)}.`,
      refType: NotificationRefType.CONTRACT,
      refId: view.id,
    });
  }

  private async getAccessible(contractId: number, user: AuthUser): Promise<Contract> {
    const contract = await this.contracts.findOne({
      where: { id: contractId },
      relations: { room: true, boardingHouse: { landlord: true }, tenant: true },
    });
    const allowed =
      contract !== null &&
      (user.role === UserRole.ADMIN ||
        (user.role === UserRole.LANDLORD && contract.boardingHouse.landlordId === user.id) ||
        (user.role === UserRole.TENANT && contract.tenantId === user.id && contract.status !== ContractStatus.DRAFT));
    if (!allowed || contract === null) {
      throw new NotFoundException('Không tìm thấy hợp đồng');
    }
    return contract;
  }

  private async lockOwnedRoom(manager: EntityManager, roomId: number, user: AuthUser): Promise<Room> {
    const room = await manager
      .getRepository(Room)
      .createQueryBuilder('room')
      .innerJoinAndSelect('room.boardingHouse', 'house')
      .where('room.id = :roomId', { roomId })
      .setLock('pessimistic_write')
      .getOne();
    if (room === null || (user.role !== UserRole.ADMIN && room.boardingHouse.landlordId !== user.id)) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    return room;
  }

  private async lockOwnedContract(manager: EntityManager, contractId: number, user: AuthUser): Promise<Contract> {
    const contract = await manager
      .getRepository(Contract)
      .createQueryBuilder('contract')
      .innerJoinAndSelect('contract.boardingHouse', 'house')
      .where('contract.id = :contractId', { contractId })
      .setLock('pessimistic_write')
      .getOne();
    if (contract === null || (user.role !== UserRole.ADMIN && contract.boardingHouse.landlordId !== user.id)) {
      throw new NotFoundException('Không tìm thấy hợp đồng');
    }
    return contract;
  }

  private toView(contract: Contract): ContractView {
    const house = contract.boardingHouse;
    // Some write paths load the house without its landlord relation.
    const landlord = house.landlord as User | undefined;
    return {
      id: contract.id,
      code: contract.code,
      status: contract.status,
      roomId: contract.roomId,
      roomCode: contract.room.code,
      houseId: contract.boardingHouseId,
      houseName: house.name,
      houseAddress: [house.addressLine, house.wardName, house.provinceName].filter((part) => part !== '').join(', '),
      landlord:
        landlord !== undefined
          ? { fullName: landlord.fullName, phone: landlord.phone, email: landlord.email }
          : null,
      tenant: {
        id: contract.tenant.id,
        fullName: contract.tenant.fullName,
        email: contract.tenant.email,
        phone: contract.tenant.phone,
      },
      startDate: contract.startDate,
      endDate: contract.endDate,
      monthlyRent: contract.monthlyRent,
      depositAmount: contract.depositAmount,
      depositStatus: contract.depositStatus,
      depositRefunded: contract.depositRefunded,
      occupantCount: contract.occupantCount,
      occupants: contract.occupants,
      serviceSnapshot: contract.serviceSnapshot,
      initElectricIndex: contract.initElectricIndex,
      initWaterIndex: contract.initWaterIndex,
      signedAt: contract.signedAt?.toISOString() ?? null,
      terminatedAt: contract.terminatedAt?.toISOString() ?? null,
      terminationNote: contract.terminationNote,
    };
  }
}
