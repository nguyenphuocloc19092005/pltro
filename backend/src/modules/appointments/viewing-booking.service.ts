import { Injectable, NotFoundException } from '@nestjs/common';
import { Between, DataSource, In, MoreThan } from 'typeorm';
import { formatDateVi } from '../../common/utils/date.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { Appointment, Room } from '../../database/entities';
import {
  AppointmentStatus,
  BookingSource,
  ListingStatus,
  NotificationRefType,
  NotificationType,
  RoomStatus,
} from '../../database/enums';
import { NotificationsService } from '../notifications/notifications.service';

/** Business-rule violation with a message that can be shown to the user as-is. */
export class BookingRuleError extends Error {
  constructor(
    message: string,
    public readonly suggestedTimes: string[] = [],
  ) {
    super(message);
  }
}

export interface BookedViewing {
  appointmentId: number;
  roomCode: string;
  houseName: string;
  scheduledAt: Date;
}

export interface BookingOptions {
  source?: BookingSource;
  note?: string | null;
}

export interface ViewingSlot {
  /** 'HH:mm' in Vietnam time. */
  time: string;
  available: boolean;
}

export interface ViewingSlotsView {
  date: string;
  roomAvailable: boolean;
  slots: ViewingSlot[];
}

export const SLOT_MINUTES = 30;
const OPEN_HOUR = 7;
const LAST_START_MINUTES = 20 * 60 + 30; // 20:30
const MIN_LEAD_MS = 60 * 60 * 1000;
export const MAX_AHEAD_DAYS = 30;
export const ACTIVE_APPOINTMENT_STATUSES = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.RESCHEDULED,
];

/** 'YYYY-MM-DD' + 'HH:mm' in Vietnam time -> UTC Date. */
export function vietnamDateTimeToUtc(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+07:00`);
}

function minutesToTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Shared by the web booking form (/phong/:id) and the chatbot dialog. */
@Injectable()
export class ViewingBookingService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  /** Cheap checks that do not need the database (used before asking the user to confirm). */
  validateSchedule(date: string, time: string, now: Date = new Date()): void {
    const scheduledAt = vietnamDateTimeToUtc(date, time);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BookingRuleError('Ngày giờ không hợp lệ, bạn nhập lại giúp mình nhé.');
    }
    const [hour, minute] = time.split(':').map(Number);
    const minutes = hour * 60 + minute;
    if (minutes < OPEN_HOUR * 60 || minutes > LAST_START_MINUTES) {
      throw new BookingRuleError('Giờ xem phòng chỉ từ 07:00 đến 20:30. Bạn chọn giờ khác nhé.');
    }
    if (scheduledAt.getTime() < now.getTime() + MIN_LEAD_MS) {
      throw new BookingRuleError('Vui lòng chọn thời gian cách hiện tại ít nhất 1 giờ.');
    }
    if (scheduledAt.getTime() > now.getTime() + MAX_AHEAD_DAYS * 24 * 60 * 60 * 1000) {
      throw new BookingRuleError(`Chỉ đặt lịch trong vòng ${MAX_AHEAD_DAYS} ngày tới.`);
    }
  }

  /** Free/busy 30-minute grid of one day. Who booked a slot is never exposed. */
  async getDaySlots(roomId: number, date: string, now: Date = new Date()): Promise<ViewingSlotsView> {
    const room = await this.dataSource.getRepository(Room).findOne({
      where: { id: roomId },
      relations: { boardingHouse: true },
    });
    if (room === null || room.boardingHouse.listingStatus !== ListingStatus.APPROVED) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    const roomAvailable = room.status === RoomStatus.AVAILABLE;

    const dayStart = vietnamDateTimeToUtc(date, '00:00');
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000 - 1);
    const booked = roomAvailable
      ? await this.dataSource.getRepository(Appointment).find({
          where: { roomId, status: In(ACTIVE_APPOINTMENT_STATUSES), scheduledAt: Between(dayStart, dayEnd) },
        })
      : [];

    const maxTime = now.getTime() + MAX_AHEAD_DAYS * 24 * 60 * 60 * 1000;
    const slots: ViewingSlot[] = [];
    for (let minutes = OPEN_HOUR * 60; minutes <= LAST_START_MINUTES; minutes += SLOT_MINUTES) {
      const time = minutesToTime(minutes);
      const start = vietnamDateTimeToUtc(date, time);
      const available =
        roomAvailable &&
        start.getTime() >= now.getTime() + MIN_LEAD_MS &&
        start.getTime() <= maxTime &&
        !this.overlaps(start, booked);
      slots.push({ time, available });
    }
    return { date, roomAvailable, slots };
  }

  async book(
    tenant: AuthUser,
    roomId: number,
    date: string,
    time: string,
    options: BookingOptions = {},
  ): Promise<BookedViewing> {
    this.validateSchedule(date, time);
    const scheduledAt = vietnamDateTimeToUtc(date, time);

    const booked = await this.dataSource.transaction(async (manager) => {
      // Row lock on the room serializes concurrent bookings of the same room.
      const room = await manager
        .getRepository(Room)
        .createQueryBuilder('room')
        .innerJoinAndSelect('room.boardingHouse', 'house')
        .where('room.id = :roomId', { roomId })
        .setLock('pessimistic_write')
        .getOne();

      if (room === null || room.boardingHouse.listingStatus !== ListingStatus.APPROVED) {
        throw new BookingRuleError('Không tìm thấy phòng này.');
      }
      if (room.status !== RoomStatus.AVAILABLE) {
        throw new BookingRuleError(`Phòng ${room.code} hiện không còn trống. Bạn tìm phòng khác nhé.`);
      }
      if (room.boardingHouse.landlordId === tenant.id) {
        throw new BookingRuleError('Bạn không thể đặt lịch xem phòng của chính mình.');
      }

      const duplicate = await manager.exists(Appointment, {
        where: {
          roomId,
          tenantId: tenant.id,
          status: In(ACTIVE_APPOINTMENT_STATUSES),
          scheduledAt: MoreThan(new Date()),
        },
      });
      if (duplicate) {
        throw new BookingRuleError(`Bạn đã có lịch xem phòng ${room.code} sắp tới rồi.`);
      }

      const dayStart = vietnamDateTimeToUtc(date, '00:00');
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000 - 1);
      const sameDay = await manager.find(Appointment, {
        where: { roomId, status: In(ACTIVE_APPOINTMENT_STATUSES), scheduledAt: Between(dayStart, dayEnd) },
      });
      if (this.overlaps(scheduledAt, sameDay)) {
        throw new BookingRuleError(
          `Khung giờ ${time} ngày ${formatDateVi(date)} đã có người đặt xem phòng ${room.code}.`,
          this.suggestFreeTimes(date, time, sameDay),
        );
      }

      const note = options.note?.trim() ?? '';
      const appointment = await manager.save(
        manager.create(Appointment, {
          roomId,
          boardingHouseId: room.boardingHouseId,
          tenantId: tenant.id,
          scheduledAt,
          durationMinutes: SLOT_MINUTES,
          status: AppointmentStatus.PENDING,
          source: options.source ?? BookingSource.CHATBOT,
          tenantNote: note === '' ? null : note,
          landlordNote: null,
          cancelledReason: null,
          remindedAt: null,
        }),
      );
      return { appointment, room };
    });

    await this.notifications.notify({
      userId: booked.room.boardingHouse.landlordId,
      type: NotificationType.APPOINTMENT_REQUESTED,
      title: `Yêu cầu xem phòng ${booked.room.code}`,
      body: `${tenant.fullName} muốn xem phòng ${booked.room.code} (${booked.room.boardingHouse.name}) lúc ${time} ngày ${formatDateVi(date)}.`,
      refType: NotificationRefType.APPOINTMENT,
      refId: booked.appointment.id,
    });

    return {
      appointmentId: booked.appointment.id,
      roomCode: booked.room.code,
      houseName: booked.room.boardingHouse.name,
      scheduledAt,
    };
  }

  private overlaps(start: Date, existing: Appointment[]): boolean {
    return existing.some(
      (item) => Math.abs(item.scheduledAt.getTime() - start.getTime()) < SLOT_MINUTES * 60 * 1000,
    );
  }

  /** Next free 30-minute slots of the same day after the requested time. */
  private suggestFreeTimes(date: string, requestedTime: string, existing: Appointment[]): string[] {
    const [hour, minute] = requestedTime.split(':').map(Number);
    const suggestions: string[] = [];
    const now = Date.now();
    for (let minutes = hour * 60 + minute + SLOT_MINUTES; minutes <= LAST_START_MINUTES; minutes += SLOT_MINUTES) {
      const time = minutesToTime(minutes);
      const start = vietnamDateTimeToUtc(date, time);
      if (start.getTime() >= now + MIN_LEAD_MS && !this.overlaps(start, existing)) {
        suggestions.push(time);
      }
      if (suggestions.length === 3) {
        break;
      }
    }
    return suggestions;
  }
}
