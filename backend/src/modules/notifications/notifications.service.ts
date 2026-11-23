import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification, User } from '../../database/entities';
import { NotificationRefType, UserRole } from '../../database/enums';
import { renderNotificationEmail } from '../mail/mail-template';
import { MailService } from '../mail/mail.service';
import { NotificationsGateway } from './notifications.gateway';
import type { CreateNotificationInput, NotificationPayload } from './notification.types';

export interface NotificationPage {
  items: NotificationPayload[];
  total: number;
  page: number;
  limit: number;
}

/** Page that shows the item, per viewer role (mirrors NotificationBell on the frontend). */
function pathFor(refType: NotificationRefType | null, refId: number | null, role: UserRole): string | null {
  const isTenant = role === UserRole.TENANT;
  switch (refType) {
    case NotificationRefType.INVOICE:
    case NotificationRefType.PAYMENT:
      return isTenant ? '/toi/hoa-don' : '/chu-tro/hoa-don';
    case NotificationRefType.CONTRACT:
      return isTenant ? '/toi/hop-dong' : refId !== null ? `/chu-tro/hop-dong/${refId}` : '/chu-tro/hop-dong';
    case NotificationRefType.APPOINTMENT:
      return isTenant ? '/toi/lich-xem' : '/chu-tro/lich-xem';
    case NotificationRefType.INCIDENT:
      return isTenant ? '/toi/su-co' : '/chu-tro/su-co';
    case NotificationRefType.BOARDING_HOUSE:
      return refId !== null ? `/chu-tro/day-tro/${refId}` : '/chu-tro/day-tro';
    default:
      return null;
  }
}

const ACTION_LABEL: Partial<Record<NotificationRefType, string>> = {
  [NotificationRefType.INVOICE]: 'Xem hóa đơn',
  [NotificationRefType.PAYMENT]: 'Xem hóa đơn',
  [NotificationRefType.CONTRACT]: 'Xem hợp đồng',
  [NotificationRefType.APPOINTMENT]: 'Xem lịch xem phòng',
  [NotificationRefType.INCIDENT]: 'Xem sự cố',
  [NotificationRefType.BOARDING_HOUSE]: 'Xem dãy trọ',
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly emailEnabled: boolean;
  private readonly frontendUrl: string;

  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly gateway: NotificationsGateway,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.emailEnabled = config.get<string>('EMAIL_NOTIFICATIONS') !== 'false';
    this.frontendUrl = (config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000').split(',')[0].trim().replace(/\/+$/, '');
  }

  /** Persists the notification first (source of truth), then pushes it to every socket of the user. */
  async notify(input: CreateNotificationInput): Promise<NotificationPayload> {
    const saved = await this.notifications.save(
      this.notifications.create({
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        refType: input.refType ?? null,
        refId: input.refId ?? null,
        isRead: false,
        readAt: null,
      }),
    );
    const payload = this.toPayload(saved);
    this.gateway.emitNotification(input.userId, payload);
    this.gateway.emitUnreadCount(input.userId, await this.countUnread(input.userId));
    if (this.emailEnabled && input.email !== false) {
      // Fire and forget: SMTP can take seconds and must never delay or fail the business action.
      void this.sendEmail(input, payload);
    }
    return payload;
  }

  /** True when this exact reminder was already sent (used by daily jobs that also run on every restart). */
  alreadySent(userId: number, type: CreateNotificationInput['type'], refId: number, title: string): Promise<boolean> {
    return this.notifications.exists({ where: { userId, type, refId, title } });
  }

  private async sendEmail(input: CreateNotificationInput, payload: NotificationPayload): Promise<void> {
    try {
      const user = await this.users.findOne({
        where: { id: input.userId },
        select: { id: true, email: true, fullName: true, role: true, isActive: true },
      });
      if (user === null || !user.isActive) {
        return;
      }
      const path = pathFor(payload.refType, payload.refId, user.role);
      const { text, html } = renderNotificationEmail({
        recipientName: user.fullName,
        title: payload.title,
        body: payload.body,
        actionUrl: path !== null ? `${this.frontendUrl}${path}` : null,
        actionLabel: (payload.refType !== null ? ACTION_LABEL[payload.refType] : undefined) ?? 'Mở PLtro',
        note: input.emailNote,
      });
      await this.mail.send({ to: user.email, subject: `PLtro - ${payload.title}`, text, html, attachments: input.attachments });
    } catch (error) {
      this.logger.error(`Email for notification #${payload.id} failed`, error instanceof Error ? error.stack : String(error));
    }
  }

  async list(userId: number, page: number, limit: number, unreadOnly: boolean): Promise<NotificationPage> {
    const [rows, total] = await this.notifications.findAndCount({
      where: unreadOnly ? { userId, isRead: false } : { userId },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items: rows.map((row) => this.toPayload(row)), total, page, limit };
  }

  countUnread(userId: number): Promise<number> {
    return this.notifications.count({ where: { userId, isRead: false } });
  }

  async markAsRead(userId: number, notificationId: number): Promise<void> {
    const result = await this.notifications.update(
      { id: notificationId, userId, isRead: false },
      { isRead: true, readAt: new Date() },
    );
    if (result.affected === 0) {
      const exists = await this.notifications.exists({ where: { id: notificationId, userId } });
      if (!exists) {
        throw new NotFoundException('Không tìm thấy thông báo');
      }
    }
    this.gateway.emitUnreadCount(userId, await this.countUnread(userId));
  }

  async markAllAsRead(userId: number): Promise<void> {
    await this.notifications.update({ userId, isRead: false }, { isRead: true, readAt: new Date() });
    this.gateway.emitUnreadCount(userId, 0);
  }

  private toPayload(notification: Notification): NotificationPayload {
    return {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      refType: notification.refType,
      refId: notification.refId,
      isRead: notification.isRead,
      createdAt: notification.createdAt.toISOString(),
    };
  }
}
