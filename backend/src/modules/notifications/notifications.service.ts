import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from '../../database/entities';
import { NotificationsGateway } from './notifications.gateway';
import type { CreateNotificationInput, NotificationPayload } from './notification.types';

export interface NotificationPage {
  items: NotificationPayload[];
  total: number;
  page: number;
  limit: number;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    private readonly gateway: NotificationsGateway,
  ) {}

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
    return payload;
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
