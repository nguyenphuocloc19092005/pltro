import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, type SelectQueryBuilder } from 'typeorm';
import { formatDateVi } from '../../common/utils/date.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { Appointment } from '../../database/entities';
import {
  AppointmentStatus,
  BookingSource,
  NotificationRefType,
  NotificationType,
  UserRole,
} from '../../database/enums';
import { NotificationsService } from '../notifications/notifications.service';
import type {
  CancelAppointmentDto,
  ConfirmAppointmentDto,
  CreateAppointmentDto,
  LandlordAppointmentsQueryDto,
  RejectAppointmentDto,
} from './dto/appointments.dto';
import { BookingRuleError, ViewingBookingService } from './viewing-booking.service';

export interface AppointmentView {
  id: number;
  /** ISO timestamp (UTC). */
  scheduledAt: string;
  /** Vietnam-time parts for display without timezone work on the client. */
  date: string;
  time: string;
  durationMinutes: number;
  status: AppointmentStatus;
  source: BookingSource;
  tenantNote: string | null;
  landlordNote: string | null;
  cancelledReason: string | null;
  room: { id: number; code: string };
  boardingHouse: { id: number; name: string; address: string };
  tenant: { id: number; fullName: string; phone: string | null; email: string };
  /** Landlord phone is only revealed to the tenant once the viewing is confirmed. */
  landlord: { fullName: string; phone: string | null };
}

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const LIST_LIMIT = 200;
/** A viewing still counts as "upcoming" until 30 minutes after its start. */
const UPCOMING_GRACE_MS = 30 * 60 * 1000;

function toVietnamParts(value: Date): { date: string; time: string } {
  const shifted = new Date(value.getTime() + VIETNAM_OFFSET_MS).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectRepository(Appointment) private readonly appointments: Repository<Appointment>,
    private readonly booking: ViewingBookingService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------- Tenant ----------

  async createForTenant(dto: CreateAppointmentDto, user: AuthUser): Promise<AppointmentView> {
    try {
      const booked = await this.booking.book(user, dto.roomId, dto.date, dto.time, {
        source: BookingSource.WEB,
        note: dto.note ?? null,
      });
      return this.getForTenant(booked.appointmentId, user);
    } catch (error) {
      if (error instanceof BookingRuleError) {
        throw new BadRequestException({ message: error.message, suggestedTimes: error.suggestedTimes });
      }
      throw error;
    }
  }

  async listForTenant(user: AuthUser): Promise<AppointmentView[]> {
    const rows = await this.baseQuery()
      .where('appointment.tenantId = :tenantId', { tenantId: user.id })
      .orderBy('appointment.scheduledAt', 'DESC')
      .take(LIST_LIMIT)
      .getMany();
    return rows.map((row) => this.toView(row, 'tenant'));
  }

  async cancelByTenant(id: number, dto: CancelAppointmentDto, user: AuthUser): Promise<AppointmentView> {
    const appointment = await this.load(id);
    if (appointment.tenantId !== user.id) {
      throw new NotFoundException('Không tìm thấy lịch xem phòng');
    }
    this.assertNotStarted(appointment, 'Lịch đã qua giờ hẹn, không thể hủy.');
    const reason = dto.reason !== undefined && dto.reason !== '' ? dto.reason : 'Người thuê hủy lịch';
    await this.transition(id, [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.RESCHEDULED], {
      status: AppointmentStatus.CANCELLED,
      cancelledReason: reason,
    });

    const { date, time } = toVietnamParts(appointment.scheduledAt);
    await this.notifications.notify({
      userId: appointment.boardingHouse.landlordId,
      type: NotificationType.APPOINTMENT_UPDATED,
      title: `Lịch xem phòng ${appointment.room.code} đã bị hủy`,
      body: `${appointment.tenant.fullName} hủy lịch xem lúc ${time} ngày ${formatDateVi(date)}. Lý do: ${reason}.`,
      refType: NotificationRefType.APPOINTMENT,
      refId: id,
    });
    return this.getForTenant(id, user);
  }

  private async getForTenant(id: number, user: AuthUser): Promise<AppointmentView> {
    const appointment = await this.load(id);
    if (appointment.tenantId !== user.id) {
      throw new NotFoundException('Không tìm thấy lịch xem phòng');
    }
    return this.toView(appointment, 'tenant');
  }

  // ---------- Landlord ----------

  async listForLandlord(user: AuthUser, query: LandlordAppointmentsQueryDto): Promise<AppointmentView[]> {
    const qb = this.baseQuery();
    if (user.role !== UserRole.ADMIN) {
      qb.where('house.landlordId = :landlordId', { landlordId: user.id });
    } else {
      qb.where('1 = 1');
    }
    if (query.boardingHouseId !== undefined) {
      qb.andWhere('appointment.boardingHouseId = :houseId', { houseId: query.boardingHouseId });
    }

    const now = new Date();
    const scope = query.scope ?? 'upcoming';
    if (scope === 'pending') {
      qb.andWhere('appointment.status = :pending', { pending: AppointmentStatus.PENDING })
        .andWhere('appointment.scheduledAt >= :now', { now })
        .orderBy('appointment.scheduledAt', 'ASC');
    } else if (scope === 'upcoming') {
      qb.andWhere('appointment.status IN (:...active)', {
        active: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.RESCHEDULED],
      })
        .andWhere('appointment.scheduledAt >= :since', { since: new Date(now.getTime() - UPCOMING_GRACE_MS) })
        .orderBy('appointment.scheduledAt', 'ASC');
    } else if (scope === 'past') {
      qb.andWhere('(appointment.scheduledAt < :now OR appointment.status IN (:...closed))', {
        now,
        closed: [AppointmentStatus.CANCELLED, AppointmentStatus.COMPLETED, AppointmentStatus.NO_SHOW],
      }).orderBy('appointment.scheduledAt', 'DESC');
    } else {
      qb.orderBy('appointment.scheduledAt', 'DESC');
    }

    const rows = await qb.take(LIST_LIMIT).getMany();
    return rows.map((row) => this.toView(row, 'landlord'));
  }

  async confirm(id: number, dto: ConfirmAppointmentDto, user: AuthUser): Promise<AppointmentView> {
    const appointment = await this.loadForLandlord(id, user);
    this.assertNotStarted(appointment, 'Lịch đã qua giờ hẹn, không thể xác nhận.');
    const note = dto.note !== undefined && dto.note !== '' ? dto.note : null;
    await this.transition(id, [AppointmentStatus.PENDING, AppointmentStatus.RESCHEDULED], {
      status: AppointmentStatus.CONFIRMED,
      landlordNote: note,
    });

    const { date, time } = toVietnamParts(appointment.scheduledAt);
    await this.notifications.notify({
      userId: appointment.tenantId,
      type: NotificationType.APPOINTMENT_UPDATED,
      title: `Chủ trọ đã xác nhận lịch xem phòng ${appointment.room.code}`,
      body:
        `Hẹn bạn lúc ${time} ngày ${formatDateVi(date)} tại ${appointment.boardingHouse.name}.` +
        (note !== null ? ` Lời nhắn: ${note}` : ''),
      refType: NotificationRefType.APPOINTMENT,
      refId: id,
    });
    return this.getForLandlord(id, user);
  }

  async reject(id: number, dto: RejectAppointmentDto, user: AuthUser): Promise<AppointmentView> {
    const appointment = await this.loadForLandlord(id, user);
    this.assertNotStarted(appointment, 'Lịch đã qua giờ hẹn, không thể hủy.');
    await this.transition(id, [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.RESCHEDULED], {
      status: AppointmentStatus.CANCELLED,
      cancelledReason: dto.reason,
    });

    const { date, time } = toVietnamParts(appointment.scheduledAt);
    const wasConfirmed = appointment.status === AppointmentStatus.CONFIRMED;
    await this.notifications.notify({
      userId: appointment.tenantId,
      type: NotificationType.APPOINTMENT_UPDATED,
      title: wasConfirmed
        ? `Chủ trọ đã hủy lịch xem phòng ${appointment.room.code}`
        : `Chủ trọ từ chối lịch xem phòng ${appointment.room.code}`,
      body: `Lịch lúc ${time} ngày ${formatDateVi(date)}. Lý do: ${dto.reason}. Bạn có thể đặt khung giờ khác.`,
      refType: NotificationRefType.APPOINTMENT,
      refId: id,
    });
    return this.getForLandlord(id, user);
  }

  /** After the viewing time: mark whether the tenant came. */
  async markOutcome(id: number, outcome: 'COMPLETED' | 'NO_SHOW', user: AuthUser): Promise<AppointmentView> {
    const appointment = await this.loadForLandlord(id, user);
    if (appointment.scheduledAt.getTime() > Date.now()) {
      throw new BadRequestException('Chưa đến giờ hẹn, chưa thể đánh dấu kết quả.');
    }
    await this.transition(id, [AppointmentStatus.CONFIRMED], {
      status: outcome === 'COMPLETED' ? AppointmentStatus.COMPLETED : AppointmentStatus.NO_SHOW,
    });
    return this.getForLandlord(id, user);
  }

  private async getForLandlord(id: number, user: AuthUser): Promise<AppointmentView> {
    return this.toView(await this.loadForLandlord(id, user), 'landlord');
  }

  private async loadForLandlord(id: number, user: AuthUser): Promise<Appointment> {
    const appointment = await this.load(id);
    if (user.role !== UserRole.ADMIN && appointment.boardingHouse.landlordId !== user.id) {
      throw new ForbiddenException('Bạn không quản lý lịch xem phòng này');
    }
    return appointment;
  }

  // ---------- Shared ----------

  private baseQuery(): SelectQueryBuilder<Appointment> {
    return this.appointments
      .createQueryBuilder('appointment')
      .innerJoinAndSelect('appointment.room', 'room')
      .innerJoinAndSelect('appointment.boardingHouse', 'house')
      .innerJoinAndSelect('house.landlord', 'landlord')
      .innerJoinAndSelect('appointment.tenant', 'tenant')
      .withDeleted();
  }

  private async load(id: number): Promise<Appointment> {
    const appointment = await this.baseQuery().where('appointment.id = :id', { id }).getOne();
    if (appointment === null) {
      throw new NotFoundException('Không tìm thấy lịch xem phòng');
    }
    return appointment;
  }

  private assertNotStarted(appointment: Appointment, message: string): void {
    if (appointment.scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException(message);
    }
  }

  /** Conditional update: fails when another request (or the reminder job) changed the status first. */
  private async transition(
    id: number,
    from: AppointmentStatus[],
    changes: Partial<Pick<Appointment, 'status' | 'landlordNote' | 'cancelledReason'>>,
  ): Promise<void> {
    const result = await this.appointments.update({ id, status: In(from) }, changes);
    if ((result.affected ?? 0) === 0) {
      throw new ConflictException('Trạng thái lịch đã thay đổi, vui lòng tải lại trang.');
    }
  }

  private toView(appointment: Appointment, viewer: 'tenant' | 'landlord'): AppointmentView {
    const house = appointment.boardingHouse;
    const { date, time } = toVietnamParts(appointment.scheduledAt);
    const revealLandlordPhone =
      viewer === 'landlord' ||
      appointment.status === AppointmentStatus.CONFIRMED ||
      appointment.status === AppointmentStatus.COMPLETED;
    return {
      id: appointment.id,
      scheduledAt: appointment.scheduledAt.toISOString(),
      date,
      time,
      durationMinutes: appointment.durationMinutes,
      status: appointment.status,
      source: appointment.source,
      tenantNote: appointment.tenantNote,
      landlordNote: appointment.landlordNote,
      cancelledReason: appointment.cancelledReason,
      room: { id: appointment.room.id, code: appointment.room.code },
      boardingHouse: {
        id: house.id,
        name: house.name,
        address: [house.addressLine, house.wardName, house.provinceName].filter((part) => part !== '').join(', '),
      },
      tenant: {
        id: appointment.tenant.id,
        fullName: appointment.tenant.fullName,
        phone: appointment.tenant.phone,
        email: appointment.tenant.email,
      },
      landlord: {
        fullName: house.landlord.fullName,
        phone: revealLandlordPhone ? house.landlord.phone : null,
      },
    };
  }
}
