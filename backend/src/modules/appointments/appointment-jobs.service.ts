import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Between, DataSource, In, IsNull, LessThan } from 'typeorm';
import { formatDateVi } from '../../common/utils/date.util';
import { Appointment } from '../../database/entities';
import { AppointmentStatus, NotificationRefType, NotificationType } from '../../database/enums';
import { NotificationsService } from '../notifications/notifications.service';

const REMIND_WINDOW_MS = 2 * 60 * 60 * 1000;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

function vietnamParts(value: Date): { date: string; time: string } {
  const shifted = new Date(value.getTime() + VIETNAM_OFFSET_MS).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

/**
 * Every 15 minutes:
 *  - CONFIRMED viewings starting within 2 hours: remind tenant and landlord once (reminded_at guards repeats);
 *  - PENDING requests whose time has passed without an answer: auto-cancel and tell the tenant.
 */
@Injectable()
export class AppointmentJobsService {
  private readonly logger = new Logger(AppointmentJobsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('*/15 * * * *', { name: 'appointment-reminders' })
  async run(): Promise<void> {
    try {
      const reminded = await this.sendReminders();
      const expired = await this.expireUnanswered();
      if (reminded + expired > 0) {
        this.logger.log(`Appointments: ${reminded} reminder(s) sent, ${expired} unanswered request(s) cancelled`);
      }
    } catch (error) {
      this.logger.error('Appointment job failed', error instanceof Error ? error.stack : String(error));
    }
  }

  private async sendReminders(now: Date = new Date()): Promise<number> {
    const repository = this.dataSource.getRepository(Appointment);
    const due = await repository.find({
      where: {
        status: AppointmentStatus.CONFIRMED,
        remindedAt: IsNull(),
        scheduledAt: Between(now, new Date(now.getTime() + REMIND_WINDOW_MS)),
      },
      relations: { room: true, boardingHouse: true, tenant: true },
      withDeleted: true,
    });

    let sent = 0;
    for (const appointment of due) {
      // Claim the row first so two instances never send the same reminder.
      const claimed = await repository.update(
        { id: appointment.id, remindedAt: IsNull(), status: AppointmentStatus.CONFIRMED },
        { remindedAt: now },
      );
      if ((claimed.affected ?? 0) === 0) {
        continue;
      }
      const { date, time } = vietnamParts(appointment.scheduledAt);
      const when = date === vietnamParts(now).date ? `${time} hôm nay` : `${time} ngày ${formatDateVi(date)}`;
      await this.notifications.notify({
        userId: appointment.tenantId,
        type: NotificationType.APPOINTMENT_REMINDER,
        title: `Sắp đến giờ xem phòng ${appointment.room.code}`,
        body: `Bạn có lịch xem phòng lúc ${when} tại ${appointment.boardingHouse.name}, ${appointment.boardingHouse.addressLine}.`,
        refType: NotificationRefType.APPOINTMENT,
        refId: appointment.id,
      });
      await this.notifications.notify({
        userId: appointment.boardingHouse.landlordId,
        type: NotificationType.APPOINTMENT_REMINDER,
        title: `Sắp có khách xem phòng ${appointment.room.code}`,
        body: `${appointment.tenant.fullName}${appointment.tenant.phone !== null ? ` (${appointment.tenant.phone})` : ''} đến xem lúc ${when}.`,
        refType: NotificationRefType.APPOINTMENT,
        refId: appointment.id,
      });
      sent += 1;
    }
    return sent;
  }

  private async expireUnanswered(now: Date = new Date()): Promise<number> {
    const repository = this.dataSource.getRepository(Appointment);
    const stale = await repository.find({
      where: { status: In([AppointmentStatus.PENDING, AppointmentStatus.RESCHEDULED]), scheduledAt: LessThan(now) },
      relations: { room: true },
      withDeleted: true,
    });

    let cancelled = 0;
    for (const appointment of stale) {
      const result = await repository.update(
        { id: appointment.id, status: In([AppointmentStatus.PENDING, AppointmentStatus.RESCHEDULED]) },
        { status: AppointmentStatus.CANCELLED, cancelledReason: 'Chủ trọ chưa xác nhận trước giờ hẹn' },
      );
      if ((result.affected ?? 0) === 0) {
        continue;
      }
      const { date, time } = vietnamParts(appointment.scheduledAt);
      await this.notifications.notify({
        userId: appointment.tenantId,
        type: NotificationType.APPOINTMENT_UPDATED,
        title: `Lịch xem phòng ${appointment.room.code} chưa được xác nhận`,
        body: `Chủ trọ chưa xác nhận lịch lúc ${time} ngày ${formatDateVi(date)} nên lịch đã tự hủy. Bạn hãy đặt khung giờ khác.`,
        refType: NotificationRefType.APPOINTMENT,
        refId: appointment.id,
      });
      cancelled += 1;
    }
    return cancelled;
  }
}
