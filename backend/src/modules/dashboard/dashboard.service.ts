import { ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource, type ObjectLiteral, type SelectQueryBuilder } from 'typeorm';
import { addDays, currentPeriodInVietnam, todayInVietnam } from '../../common/utils/date.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { Appointment, BoardingHouse, Contract, Incident, Invoice, InvoiceItem, Room, User } from '../../database/entities';
import {
  AppointmentStatus,
  ContractStatus,
  IncidentPriority,
  IncidentStatus,
  InvoiceItemType,
  InvoiceStatus,
  RoomStatus,
  UserRole,
} from '../../database/enums';

export interface MonthlyRevenueView {
  period: string;
  rent: number;
  electricity: number;
  water: number;
  services: number;
  /** Money actually received for that period's invoices. */
  collected: number;
}

export interface DashboardView {
  landlordName: string;
  boardingHouses: Array<{ id: number; name: string }>;
  currentPeriod: string;
  revenue: MonthlyRevenueView[];
  roomStatus: Array<{ status: RoomStatus; count: number }>;
  incidents: { open: number; urgent: number; oldestOpenDays: number };
  unpaidInvoices: { count: number; amount: number };
  overdueInvoices: { count: number; amount: number };
  upcomingViewings: Array<{
    id: number;
    scheduledAt: string;
    status: AppointmentStatus;
    roomCode: string;
    tenantName: string;
  }>;
  expiringContracts: Array<{ id: number; code: string; roomCode: string; tenantName: string; endDate: string; daysLeft: number }>;
}

const MONTHS = 6;
const EXPIRING_WITHIN_DAYS = 30;
const VIEWING_HORIZON_MS = 48 * 60 * 60 * 1000;
const BILLED_STATUSES = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID, InvoiceStatus.OVERDUE];
const UNPAID_STATUSES = [InvoiceStatus.ISSUED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE];
const ROOM_STATUS_ORDER = [RoomStatus.OCCUPIED, RoomStatus.DEPOSITED, RoomStatus.AVAILABLE, RoomStatus.MAINTENANCE];

/** '2026-11', -2 -> '2026-09' */
function shiftPeriod(period: string, months: number): string {
  const [year, month] = period.split('-').map(Number);
  const index = year * 12 + (month - 1) + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

function toNumber(value: string | number | null | undefined): number {
  return value === null || value === undefined ? 0 : Number(value);
}

/** Read-only aggregates for /chu-tro/dashboard. Each block is one grouped query. */
@Injectable()
export class DashboardService {
  constructor(private readonly dataSource: DataSource) {}

  async get(user: AuthUser, houseId: number | undefined): Promise<DashboardView> {
    const houses = await this.dataSource.getRepository(BoardingHouse).find({
      where: user.role === UserRole.ADMIN ? {} : { landlordId: user.id },
      select: { id: true, name: true },
      order: { createdAt: 'ASC' },
    });
    if (houseId !== undefined && !houses.some((house) => house.id === houseId)) {
      throw new ForbiddenException('Bạn không quản lý dãy trọ này');
    }
    const landlord = await this.dataSource.getRepository(User).findOne({ where: { id: user.id }, select: { fullName: true } });

    const currentPeriod = currentPeriodInVietnam();
    const periods = Array.from({ length: MONTHS }, (_, index) => shiftPeriod(currentPeriod, index - (MONTHS - 1)));

    const [revenue, roomStatus, incidents, unpaid, overdue, upcomingViewings, expiringContracts] = await Promise.all([
      this.revenue(user, houseId, periods),
      this.roomStatus(user, houseId),
      this.incidents(user, houseId),
      this.invoiceTotals(user, houseId, UNPAID_STATUSES),
      this.invoiceTotals(user, houseId, [InvoiceStatus.OVERDUE]),
      this.upcomingViewings(user, houseId),
      this.expiringContracts(user, houseId),
    ]);

    return {
      landlordName: landlord?.fullName ?? user.fullName,
      boardingHouses: houses.map((house) => ({ id: house.id, name: house.name })),
      currentPeriod,
      revenue,
      roomStatus,
      incidents,
      unpaidInvoices: unpaid,
      overdueInvoices: overdue,
      upcomingViewings,
      expiringContracts,
    };
  }

  /** Restricts any query joined to `house` to the caller's houses (and the optional filter). */
  private scope<T extends ObjectLiteral>(
    qb: SelectQueryBuilder<T>,
    user: AuthUser,
    houseId: number | undefined,
  ): SelectQueryBuilder<T> {
    if (user.role !== UserRole.ADMIN) {
      qb.andWhere('house.landlordId = :landlordId', { landlordId: user.id });
    }
    if (houseId !== undefined) {
      qb.andWhere('house.id = :houseId', { houseId });
    }
    return qb;
  }

  private async revenue(user: AuthUser, houseId: number | undefined, periods: string[]): Promise<MonthlyRevenueView[]> {
    const items = await this.scope(
      this.dataSource
        .getRepository(InvoiceItem)
        .createQueryBuilder('item')
        .innerJoin('item.invoice', 'invoice')
        .innerJoin('invoice.boardingHouse', 'house')
        .withDeleted()
        .where('invoice.period IN (:...periods)', { periods })
        .andWhere('invoice.status IN (:...billed)', { billed: BILLED_STATUSES }),
      user,
      houseId,
    )
      .select('invoice.period', 'period')
      .addSelect('item.itemType', 'itemType')
      .addSelect('SUM(item.amount)', 'amount')
      .groupBy('invoice.period')
      .addGroupBy('item.itemType')
      .getRawMany<{ period: string; itemType: InvoiceItemType; amount: string }>();

    const collected = await this.scope(
      this.dataSource
        .getRepository(Invoice)
        .createQueryBuilder('invoice')
        .innerJoin('invoice.boardingHouse', 'house')
        .withDeleted()
        .where('invoice.period IN (:...periods)', { periods })
        .andWhere('invoice.status IN (:...billed)', { billed: BILLED_STATUSES }),
      user,
      houseId,
    )
      .select('invoice.period', 'period')
      .addSelect('SUM(invoice.paidAmount)', 'paid')
      .groupBy('invoice.period')
      .getRawMany<{ period: string; paid: string }>();

    return periods.map((period) => {
      const sum = (types: InvoiceItemType[]): number =>
        items
          .filter((row) => row.period === period && types.includes(row.itemType))
          .reduce((total, row) => total + toNumber(row.amount), 0);
      return {
        period,
        rent: sum([InvoiceItemType.RENT]),
        electricity: sum([InvoiceItemType.ELECTRICITY]),
        water: sum([InvoiceItemType.WATER]),
        // Debt carried over is not new revenue; discounts reduce service income.
        services: Math.max(0, sum([InvoiceItemType.SERVICE, InvoiceItemType.OTHER, InvoiceItemType.DISCOUNT])),
        collected: toNumber(collected.find((row) => row.period === period)?.paid),
      };
    });
  }

  private async roomStatus(user: AuthUser, houseId: number | undefined): Promise<DashboardView['roomStatus']> {
    const rows = await this.scope(
      this.dataSource.getRepository(Room).createQueryBuilder('room').innerJoin('room.boardingHouse', 'house').where('1 = 1'),
      user,
      houseId,
    )
      .select('room.status', 'status')
      .addSelect('COUNT(*)', 'total')
      .groupBy('room.status')
      .getRawMany<{ status: RoomStatus; total: string }>();
    return ROOM_STATUS_ORDER.map((status) => ({
      status,
      count: toNumber(rows.find((row) => row.status === status)?.total),
    }));
  }

  private async incidents(user: AuthUser, houseId: number | undefined): Promise<DashboardView['incidents']> {
    const row = await this.scope(
      this.dataSource
        .getRepository(Incident)
        .createQueryBuilder('incident')
        .innerJoin('incident.boardingHouse', 'house')
        .where('incident.status IN (:...active)', { active: [IncidentStatus.OPEN, IncidentStatus.IN_PROGRESS] }),
      user,
      houseId,
    )
      .select('COUNT(*)', 'open')
      .addSelect('SUM(CASE WHEN incident.priority = :urgent THEN 1 ELSE 0 END)', 'urgent')
      .addSelect('MIN(incident.createdAt)', 'oldest')
      .setParameter('urgent', IncidentPriority.URGENT)
      .getRawOne<{ open: string; urgent: string | null; oldest: Date | string | null }>();

    const oldest = row?.oldest !== null && row?.oldest !== undefined ? new Date(row.oldest) : null;
    return {
      open: toNumber(row?.open),
      urgent: toNumber(row?.urgent),
      oldestOpenDays: oldest !== null ? Math.max(0, Math.floor((Date.now() - oldest.getTime()) / 86_400_000)) : 0,
    };
  }

  private async invoiceTotals(
    user: AuthUser,
    houseId: number | undefined,
    statuses: InvoiceStatus[],
  ): Promise<{ count: number; amount: number }> {
    const row = await this.scope(
      this.dataSource
        .getRepository(Invoice)
        .createQueryBuilder('invoice')
        .innerJoin('invoice.boardingHouse', 'house')
        .where('invoice.status IN (:...statuses)', { statuses }),
      user,
      houseId,
    )
      .select('COUNT(*)', 'count')
      .addSelect('SUM(invoice.totalAmount - invoice.paidAmount)', 'amount')
      .getRawOne<{ count: string; amount: string | null }>();
    return { count: toNumber(row?.count), amount: toNumber(row?.amount) };
  }

  private async upcomingViewings(user: AuthUser, houseId: number | undefined): Promise<DashboardView['upcomingViewings']> {
    const now = new Date();
    const rows = await this.scope(
      this.dataSource
        .getRepository(Appointment)
        .createQueryBuilder('appointment')
        .innerJoinAndSelect('appointment.room', 'room')
        .innerJoinAndSelect('appointment.tenant', 'tenant')
        .innerJoin('appointment.boardingHouse', 'house')
        .withDeleted()
        .where('appointment.status IN (:...active)', { active: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] })
        .andWhere('appointment.scheduledAt BETWEEN :from AND :to', {
          from: now,
          to: new Date(now.getTime() + VIEWING_HORIZON_MS),
        }),
      user,
      houseId,
    )
      .orderBy('appointment.scheduledAt', 'ASC')
      .take(5)
      .getMany();
    return rows.map((row) => ({
      id: row.id,
      scheduledAt: row.scheduledAt.toISOString(),
      status: row.status,
      roomCode: row.room.code,
      tenantName: row.tenant.fullName,
    }));
  }

  private async expiringContracts(user: AuthUser, houseId: number | undefined): Promise<DashboardView['expiringContracts']> {
    const today = todayInVietnam();
    const rows = await this.scope(
      this.dataSource
        .getRepository(Contract)
        .createQueryBuilder('contract')
        .innerJoinAndSelect('contract.room', 'room')
        .innerJoinAndSelect('contract.tenant', 'tenant')
        .innerJoin('contract.boardingHouse', 'house')
        .withDeleted()
        .where('contract.status = :active', { active: ContractStatus.ACTIVE })
        .andWhere('contract.endDate BETWEEN :today AND :until', {
          today,
          until: addDays(today, EXPIRING_WITHIN_DAYS),
        }),
      user,
      houseId,
    )
      .orderBy('contract.endDate', 'ASC')
      .take(5)
      .getMany();
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      roomCode: row.room.code,
      tenantName: row.tenant.fullName,
      endDate: row.endDate,
      daysLeft: Math.round((Date.parse(`${row.endDate}T00:00:00Z`) - todayMs) / 86_400_000),
    }));
  }
}
