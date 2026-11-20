import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, QueryFailedError, Repository } from 'typeorm';
import { addDays, currentPeriodInVietnam, todayInVietnam } from '../../../common/utils/date.util';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { BoardingHouse, Contract, Invoice, InvoiceItem, Room, UtilityReading } from '../../../database/entities';
import { ContractStatus, EmailStatus, InvoiceStatus, UserRole, UtilityType } from '../../../database/enums';
import {
  BillingRuleError,
  buildInvoiceDraft,
  computeConsumption,
  requiredMeterTypes,
  utilityLabel,
  type InvoiceDraft,
  type MeterReadingValue,
} from '../domain/billing-calculator';
import { INVOICES_ISSUED_EVENT, InvoicesIssuedEvent } from '../events/invoices-issued.event';
import type { ClosePeriodDto, MeterInputDto, RoomReadingDto } from '../presentation/dto/billing.dto';

export interface RowError {
  roomId: number;
  roomCode: string | null;
  field: string;
  message: string;
}

export interface MeterDraft {
  utilityType: UtilityType;
  oldIndex: number;
  /** Already closed for this period (cannot close again). */
  closedNewIndex: number | null;
}

export interface ClosingDraftRow {
  contractId: number;
  roomId: number;
  roomCode: string;
  tenantId: number;
  tenantName: string;
  occupantCount: number;
  meters: MeterDraft[];
  invoiceIssued: boolean;
}

export interface IssuedInvoiceSummary {
  id: number;
  code: string;
  roomId: number;
  roomCode: string;
  totalAmount: number;
}

export interface ClosePeriodResult {
  period: string;
  invoiceCount: number;
  totalAmount: number;
  invoices: IssuedInvoiceSummary[];
}

const METER_FIELDS: ReadonlyArray<{ type: UtilityType; field: 'electricity' | 'water' }> = [
  { type: UtilityType.ELECTRICITY, field: 'electricity' },
  { type: UtilityType.WATER, field: 'water' },
];

const readingKey = (contractId: number, type: UtilityType): string => `${contractId}:${type}`;

@Injectable()
export class BillingService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(BoardingHouse) private readonly houses: Repository<BoardingHouse>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /** Data for the "Chốt số" screen: each active contract with its old meter indexes pre-filled. */
  async getClosingDraft(houseId: number, period: string, user: AuthUser): Promise<ClosingDraftRow[]> {
    await this.getAccessibleHouse(houseId, user);
    const manager = this.dataSource.manager;

    const contracts = await manager.find(Contract, {
      where: { boardingHouseId: houseId, status: ContractStatus.ACTIVE },
      relations: { room: true, tenant: true },
      order: { roomId: 'ASC' },
    });
    if (contracts.length === 0) {
      return [];
    }
    const contractIds = contracts.map((contract) => contract.id);
    const previous = await this.loadPreviousReadings(manager, contractIds, period);
    const current = await manager.find(UtilityReading, { where: { contractId: In(contractIds), period } });
    const currentByKey = new Map(current.map((reading) => [readingKey(reading.contractId, reading.type), reading]));
    const invoiced = await manager.find(Invoice, {
      select: { contractId: true },
      where: { contractId: In(contractIds), period, status: Not(InvoiceStatus.CANCELLED) },
    });
    const invoicedContractIds = new Set(invoiced.map((invoice) => invoice.contractId));

    return contracts.map((contract) => ({
      contractId: contract.id,
      roomId: contract.roomId,
      roomCode: contract.room.code,
      tenantId: contract.tenantId,
      tenantName: contract.tenant.fullName,
      occupantCount: contract.occupantCount,
      invoiceIssued: invoicedContractIds.has(contract.id),
      meters: [...requiredMeterTypes(contract.serviceSnapshot)].map((type) => ({
        utilityType: type,
        oldIndex: this.resolveOldIndex(contract, type, previous),
        closedNewIndex: currentByKey.get(readingKey(contract.id, type))?.newIndex ?? null,
      })),
    }));
  }

  /**
   * Landlord submits new meter indexes for a boarding house:
   * validate -> save readings -> compute invoices -> commit (all-or-nothing)
   * -> emit event (PDF generation + Socket.IO notifications run asynchronously).
   */
  async closePeriod(houseId: number, dto: ClosePeriodDto, user: AuthUser): Promise<ClosePeriodResult> {
    const house = await this.getAccessibleHouse(houseId, user);
    this.assertPeriodNotInFuture(dto.period);
    this.assertNoDuplicateRooms(dto.readings);

    let result: ClosePeriodResult;
    try {
      result = await this.dataSource.transaction((manager) => this.closePeriodInTransaction(manager, house, dto, user));
    } catch (error) {
      if (error instanceof QueryFailedError && 'code' in error.driverError && error.driverError.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Kỳ này vừa được chốt bởi một thao tác khác, vui lòng tải lại trang');
      }
      throw error;
    }

    if (result.invoiceCount > 0) {
      this.eventEmitter.emit(
        INVOICES_ISSUED_EVENT,
        new InvoicesIssuedEvent(
          result.invoices.map((invoice) => invoice.id),
          house.id,
          dto.period,
          user.id,
        ),
      );
    }
    return result;
  }

  /** Re-generates the PDF and re-sends the notification of one invoice. */
  async resendInvoice(invoiceId: number, user: AuthUser): Promise<void> {
    const invoice = await this.dataSource.manager.findOne(Invoice, { where: { id: invoiceId } });
    if (invoice === null) {
      throw new NotFoundException('Không tìm thấy hóa đơn');
    }
    await this.getAccessibleHouse(invoice.boardingHouseId, user);
    if (invoice.status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException('Hóa đơn đã bị hủy');
    }
    this.eventEmitter.emit(
      INVOICES_ISSUED_EVENT,
      new InvoicesIssuedEvent([invoice.id], invoice.boardingHouseId, invoice.period, user.id),
    );
  }

  private async closePeriodInTransaction(
    manager: EntityManager,
    house: BoardingHouse,
    dto: ClosePeriodDto,
    user: AuthUser,
  ): Promise<ClosePeriodResult> {
    const roomIds = dto.readings.map((reading) => reading.roomId);

    // Lock active contracts of the requested rooms: concurrent closes of the same rooms are serialized.
    const contracts = await manager
      .getRepository(Contract)
      .createQueryBuilder('contract')
      .where('contract.boardingHouseId = :houseId', { houseId: house.id })
      .andWhere('contract.status = :status', { status: ContractStatus.ACTIVE })
      .andWhere('contract.roomId IN (:...roomIds)', { roomIds })
      .setLock('pessimistic_write')
      .getMany();

    const rooms = await manager.find(Room, { where: { id: In(roomIds), boardingHouseId: house.id } });
    const roomById = new Map(rooms.map((room) => [room.id, room]));
    const contractByRoom = new Map(contracts.map((contract) => [contract.roomId, contract]));
    const contractIds = contracts.map((contract) => contract.id);

    const errors: RowError[] = [];
    const pushError = (roomId: number, field: string, message: string): void => {
      errors.push({ roomId, roomCode: roomById.get(roomId)?.code ?? null, field, message });
    };

    const alreadyRead =
      contractIds.length > 0
        ? await manager.find(UtilityReading, { where: { contractId: In(contractIds), period: dto.period } })
        : [];
    const alreadyReadKeys = new Set(alreadyRead.map((reading) => readingKey(reading.contractId, reading.type)));
    const alreadyInvoiced =
      contractIds.length > 0
        ? await manager.find(Invoice, {
            where: { contractId: In(contractIds), period: dto.period, status: Not(InvoiceStatus.CANCELLED) },
          })
        : [];
    const invoicedContractIds = new Set(alreadyInvoiced.map((invoice) => invoice.contractId));
    const previous = await this.loadPreviousReadings(manager, contractIds, dto.period);

    // ---- 1. Validate every row first, so the landlord sees all errors at once ----
    const preparedReadings = new Map<number, Partial<Record<UtilityType, MeterReadingValue & { photoUrl: string | null }>>>();

    for (const item of dto.readings) {
      if (!roomById.has(item.roomId)) {
        pushError(item.roomId, 'roomId', 'Phòng không thuộc dãy trọ này');
        continue;
      }
      const contract = contractByRoom.get(item.roomId);
      if (contract === undefined) {
        pushError(item.roomId, 'roomId', 'Phòng không có hợp đồng đang hiệu lực');
        continue;
      }
      if (contract.startDate.slice(0, 7) > dto.period) {
        pushError(item.roomId, 'period', `Hợp đồng bắt đầu từ ${contract.startDate}, chưa thể chốt kỳ ${dto.period}`);
        continue;
      }
      if (invoicedContractIds.has(contract.id)) {
        pushError(item.roomId, 'period', `Đã có hóa đơn kỳ ${dto.period}`);
        continue;
      }

      const metered = requiredMeterTypes(contract.serviceSnapshot);
      const values: Partial<Record<UtilityType, MeterReadingValue & { photoUrl: string | null }>> = {};

      for (const { type, field } of METER_FIELDS) {
        const input: MeterInputDto | undefined = item[field];
        const label = utilityLabel(type);
        if (!metered.has(type)) {
          if (input !== undefined) {
            pushError(item.roomId, field, `${label} của phòng này không tính theo đồng hồ`);
          }
          continue;
        }
        if (input === undefined) {
          pushError(item.roomId, field, `Thiếu chỉ số ${label.toLowerCase()} mới`);
          continue;
        }
        if (alreadyReadKeys.has(readingKey(contract.id, type))) {
          pushError(item.roomId, field, `${label} kỳ ${dto.period} đã được chốt`);
          continue;
        }

        const value: MeterReadingValue = {
          oldIndex: this.resolveOldIndex(contract, type, previous),
          newIndex: input.newIndex,
          isMeterReplaced: input.isMeterReplaced === true,
          replacedFinalIndex: input.isMeterReplaced === true ? (input.replacedFinalIndex ?? null) : null,
        };
        try {
          computeConsumption(value);
          values[type] = { ...value, photoUrl: input.photoUrl ?? null };
        } catch (error) {
          if (error instanceof BillingRuleError) {
            pushError(item.roomId, field, `${label}: ${error.message}`);
          } else {
            throw error;
          }
        }
      }
      preparedReadings.set(contract.id, values);
    }

    if (errors.length > 0) {
      throw new UnprocessableEntityException({ message: 'Dữ liệu chốt số không hợp lệ', errors });
    }

    // ---- 2. Persist readings and invoices ----
    const issueDate = todayInVietnam();
    const dueDate = addDays(issueDate, house.paymentDueDays);
    const periodCode = dto.period.replace('-', '');
    const recordedAt = new Date();
    const summaries: IssuedInvoiceSummary[] = [];

    for (const item of dto.readings) {
      const contract = contractByRoom.get(item.roomId);
      const room = roomById.get(item.roomId);
      const values = contract !== undefined ? preparedReadings.get(contract.id) : undefined;
      if (contract === undefined || room === undefined || values === undefined) {
        continue;
      }

      const savedReadings = new Map<UtilityType, UtilityReading>();
      for (const { type } of METER_FIELDS) {
        const value = values[type];
        if (value === undefined) {
          continue;
        }
        const reading = await manager.save(
          manager.create(UtilityReading, {
            roomId: room.id,
            contractId: contract.id,
            boardingHouseId: house.id,
            type,
            period: dto.period,
            oldIndex: value.oldIndex,
            newIndex: value.newIndex,
            isMeterReplaced: value.isMeterReplaced,
            replacedFinalIndex: value.replacedFinalIndex,
            photoUrl: value.photoUrl,
            recordedById: user.id,
            recordedAt,
          }),
        );
        savedReadings.set(type, reading);
      }

      let draft: InvoiceDraft;
      try {
        draft = buildInvoiceDraft({
          period: dto.period,
          monthlyRent: contract.monthlyRent,
          contractStartDate: contract.startDate,
          contractEndDate: contract.endDate,
          occupantCount: contract.occupantCount,
          services: contract.serviceSnapshot,
          readings: values,
        });
      } catch (error) {
        if (error instanceof BillingRuleError) {
          throw new UnprocessableEntityException({
            message: 'Dữ liệu chốt số không hợp lệ',
            errors: [{ roomId: room.id, roomCode: room.code, field: 'contract', message: error.message }],
          });
        }
        throw error;
      }

      // Cancelled invoices keep their code, so a re-issue gets the next sequence number.
      const sequence = (await manager.count(Invoice, { where: { contractId: contract.id, period: dto.period } })) + 1;
      const roomCode = room.code.replace(/[^A-Za-z0-9]/g, '');
      const invoice = await manager.save(
        manager.create(Invoice, {
          code: `INV-${periodCode}-${roomCode}-${contract.id}-${sequence}`,
          contractId: contract.id,
          boardingHouseId: house.id,
          roomId: room.id,
          tenantId: contract.tenantId,
          period: dto.period,
          issueDate,
          dueDate,
          rentAmount: draft.rentAmount,
          utilityAmount: draft.utilityAmount,
          serviceAmount: draft.serviceAmount,
          // Unpaid older invoices stay payable on their own; they are not merged to avoid double counting.
          previousDebt: 0,
          discountAmount: 0,
          totalAmount: draft.totalAmount,
          paidAmount: 0,
          status: InvoiceStatus.ISSUED,
          emailStatus: EmailStatus.PENDING,
          emailRetryCount: 0,
          pdfUrl: null,
          paidAt: null,
          cancelledReason: null,
          note: null,
          items: draft.lines.map((line) =>
            manager.create(InvoiceItem, {
              itemType: line.itemType,
              description: line.description,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
              amount: line.amount,
              utilityReadingId: line.utilityType !== null ? (savedReadings.get(line.utilityType)?.id ?? null) : null,
              sortOrder: line.sortOrder,
            }),
          ),
        }),
      );

      summaries.push({
        id: invoice.id,
        code: invoice.code,
        roomId: room.id,
        roomCode: room.code,
        totalAmount: invoice.totalAmount,
      });
    }

    return {
      period: dto.period,
      invoiceCount: summaries.length,
      totalAmount: summaries.reduce((sum, invoice) => sum + invoice.totalAmount, 0),
      invoices: summaries,
    };
  }

  /** Latest reading before `period` of each (contract, type); first period falls back to the handover index. */
  private async loadPreviousReadings(
    manager: EntityManager,
    contractIds: number[],
    period: string,
  ): Promise<Map<string, UtilityReading>> {
    const result = new Map<string, UtilityReading>();
    if (contractIds.length === 0) {
      return result;
    }
    const rows = await manager
      .getRepository(UtilityReading)
      .createQueryBuilder('reading')
      .where('reading.contractId IN (:...contractIds)', { contractIds })
      .andWhere('reading.period < :period', { period })
      .orderBy('reading.period', 'DESC')
      .getMany();
    for (const row of rows) {
      const key = readingKey(row.contractId, row.type);
      if (!result.has(key)) {
        result.set(key, row);
      }
    }
    return result;
  }

  private resolveOldIndex(contract: Contract, type: UtilityType, previous: Map<string, UtilityReading>): number {
    const last = previous.get(readingKey(contract.id, type));
    if (last !== undefined) {
      return last.newIndex;
    }
    return type === UtilityType.ELECTRICITY ? contract.initElectricIndex : contract.initWaterIndex;
  }

  /** Landlords may only act on their own houses; admins on any house. */
  private async getAccessibleHouse(houseId: number, user: AuthUser): Promise<BoardingHouse> {
    const house = await this.houses.findOne({ where: { id: houseId } });
    if (house === null) {
      throw new NotFoundException('Không tìm thấy dãy trọ');
    }
    if (user.role === UserRole.LANDLORD && house.landlordId !== user.id) {
      throw new ForbiddenException('Bạn không quản lý dãy trọ này');
    }
    if (user.role === UserRole.TENANT) {
      throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này');
    }
    return house;
  }

  private assertPeriodNotInFuture(period: string): void {
    if (period > currentPeriodInVietnam()) {
      throw new BadRequestException('Không thể chốt số cho kỳ trong tương lai');
    }
  }

  private assertNoDuplicateRooms(readings: RoomReadingDto[]): void {
    const seen = new Set<number>();
    for (const reading of readings) {
      if (seen.has(reading.roomId)) {
        throw new BadRequestException(`Phòng ${reading.roomId} bị nhập trùng`);
      }
      seen.add(reading.roomId);
    }
  }
}
