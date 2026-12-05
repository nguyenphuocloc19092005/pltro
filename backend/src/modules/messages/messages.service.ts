import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, LessThan, MoreThan, Repository } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { Conversation, ConversationMessage, Room } from '../../database/entities';
import { ListingStatus, UserRole } from '../../database/enums';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import type { MessagesQueryDto, SendMessageDto } from './dto/messages.dto';

export interface MessageView {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string;
}

export interface ConversationView {
  id: number;
  /** The other participant, from the viewer's point of view. */
  counterpart: { id: number; fullName: string; avatarUrl: string | null; role: 'TENANT' | 'LANDLORD' };
  room: { id: number; code: string; houseName: string } | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unread: number;
}

export interface MessagePage {
  items: MessageView[];
  hasMore: boolean;
}

const PAGE_SIZE = 40;
const PREVIEW_LENGTH = 120;
/** Anti-spam: at most this many messages per sender per minute. */
const MAX_MESSAGES_PER_MINUTE = 20;
const LIST_LIMIT = 100;

/** Direct messages between a tenant and a landlord. Delivered live over the notifications socket. */
@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Conversation) private readonly conversations: Repository<Conversation>,
    @InjectRepository(ConversationMessage) private readonly messages: Repository<ConversationMessage>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    private readonly dataSource: DataSource,
    private readonly gateway: NotificationsGateway,
  ) {}

  /** Tenant opens (or reopens) the thread with the landlord of a listed room. */
  async start(roomId: number, user: AuthUser): Promise<ConversationView> {
    const room = await this.rooms.findOne({ where: { id: roomId }, relations: { boardingHouse: true } });
    if (room === null || room.boardingHouse.listingStatus !== ListingStatus.APPROVED) {
      throw new NotFoundException('Không tìm thấy phòng');
    }
    const landlordId = room.boardingHouse.landlordId;
    if (landlordId === user.id) {
      throw new ForbiddenException('Bạn không thể nhắn tin cho chính mình');
    }

    // INSERT IGNORE keeps one thread per tenant/landlord pair even if two tabs start it at once.
    await this.conversations
      .createQueryBuilder()
      .insert()
      .into(Conversation)
      .values({ tenantId: user.id, landlordId, roomId, tenantLastReadId: 0, landlordLastReadId: 0 })
      .orIgnore()
      .execute();
    await this.conversations.update({ tenantId: user.id, landlordId }, { roomId });

    const conversation = await this.conversations.findOneOrFail({ where: { tenantId: user.id, landlordId } });
    return this.view(conversation.id, user);
  }

  async list(user: AuthUser): Promise<ConversationView[]> {
    const isTenant = user.role === UserRole.TENANT;
    const rows = await this.conversations
      .createQueryBuilder('conversation')
      .leftJoinAndSelect('conversation.tenant', 'tenant')
      .leftJoinAndSelect('conversation.landlord', 'landlord')
      .leftJoinAndSelect('conversation.room', 'room')
      .leftJoinAndSelect('room.boardingHouse', 'house')
      .withDeleted()
      .where(isTenant ? 'conversation.tenantId = :userId' : 'conversation.landlordId = :userId', { userId: user.id })
      .andWhere('conversation.lastMessageAt IS NOT NULL')
      .orderBy('conversation.lastMessageAt', 'DESC')
      .take(LIST_LIMIT)
      .getMany();
    const unread = await this.unreadByConversation(rows, user);
    return rows.map((conversation) => this.toView(conversation, user, unread.get(conversation.id) ?? 0));
  }

  async unreadCount(user: AuthUser): Promise<number> {
    const isTenant = user.role === UserRole.TENANT;
    const lastRead = isTenant ? 'conversation.tenantLastReadId' : 'conversation.landlordLastReadId';
    const result = await this.messages
      .createQueryBuilder('message')
      .innerJoin('message.conversation', 'conversation')
      .where(isTenant ? 'conversation.tenantId = :userId' : 'conversation.landlordId = :userId', { userId: user.id })
      .andWhere('message.senderId <> :userId', { userId: user.id })
      .andWhere(`message.id > ${lastRead}`)
      .getCount();
    return result;
  }

  /** Newest page first; also marks the thread as read when loading the latest page. */
  async messagesOf(conversationId: number, query: MessagesQueryDto, user: AuthUser): Promise<MessagePage> {
    const conversation = await this.load(conversationId, user);
    const rows = await this.messages.find({
      where: { conversationId, ...(query.before !== undefined ? { id: LessThan(query.before) } : {}) },
      order: { id: 'DESC' },
      take: PAGE_SIZE + 1,
    });
    const hasMore = rows.length > PAGE_SIZE;
    const page = rows.slice(0, PAGE_SIZE).reverse();
    if (query.before === undefined && page.length > 0) {
      await this.markRead(conversation, page[page.length - 1].id, user);
    }
    return { items: page.map((message) => this.toMessageView(message)), hasMore };
  }

  async send(conversationId: number, dto: SendMessageDto, user: AuthUser): Promise<MessageView> {
    const conversation = await this.load(conversationId, user);
    const recent = await this.messages.count({
      where: { senderId: user.id, createdAt: MoreThan(new Date(Date.now() - 60_000)) },
    });
    if (recent >= MAX_MESSAGES_PER_MINUTE) {
      throw new HttpException('Bạn gửi quá nhanh, vui lòng chờ một chút.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const message = await manager.save(
        manager.create(ConversationMessage, { conversationId, senderId: user.id, body: dto.body }),
      );
      const isTenant = conversation.tenantId === user.id;
      await manager.update(Conversation, conversationId, {
        lastMessageAt: message.createdAt,
        lastMessagePreview: dto.body.replace(/\s+/g, ' ').slice(0, PREVIEW_LENGTH),
        // Sending implies having read everything before it.
        ...(isTenant ? { tenantLastReadId: message.id } : { landlordLastReadId: message.id }),
      });
      return message;
    });

    const view = this.toMessageView(saved);
    const recipientId = conversation.tenantId === user.id ? conversation.landlordId : conversation.tenantId;
    this.gateway.emitMessage(user.id, view);
    this.gateway.emitMessage(recipientId, view);
    const recipientRole = recipientId === conversation.tenantId ? UserRole.TENANT : UserRole.LANDLORD;
    const recipientUnread = await this.unreadCount({ id: recipientId, role: recipientRole, email: '', fullName: '' });
    this.gateway.emitMessageUnreadCount(recipientId, recipientUnread);
    return view;
  }

  async read(conversationId: number, user: AuthUser): Promise<void> {
    const conversation = await this.load(conversationId, user);
    const last = await this.messages.findOne({ where: { conversationId }, order: { id: 'DESC' }, select: { id: true } });
    if (last !== null) {
      await this.markRead(conversation, last.id, user);
    }
  }

  async view(conversationId: number, user: AuthUser): Promise<ConversationView> {
    await this.load(conversationId, user);
    const conversation = await this.conversations
      .createQueryBuilder('conversation')
      .leftJoinAndSelect('conversation.tenant', 'tenant')
      .leftJoinAndSelect('conversation.landlord', 'landlord')
      .leftJoinAndSelect('conversation.room', 'room')
      .leftJoinAndSelect('room.boardingHouse', 'house')
      .withDeleted()
      .where('conversation.id = :conversationId', { conversationId })
      .getOneOrFail();
    const unread = await this.unreadByConversation([conversation], user);
    return this.toView(conversation, user, unread.get(conversation.id) ?? 0);
  }

  // ---------- helpers ----------

  /** Only the two participants can read or write a thread. */
  private async load(conversationId: number, user: AuthUser): Promise<Conversation> {
    const conversation = await this.conversations.findOne({ where: { id: conversationId } });
    if (conversation === null || (conversation.tenantId !== user.id && conversation.landlordId !== user.id)) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }
    return conversation;
  }

  private async markRead(conversation: Conversation, messageId: number, user: AuthUser): Promise<void> {
    const isTenant = conversation.tenantId === user.id;
    const current = isTenant ? conversation.tenantLastReadId : conversation.landlordLastReadId;
    if (messageId <= current) {
      return;
    }
    // Conditional update: never move the read marker backwards when two tabs race.
    await this.conversations
      .createQueryBuilder()
      .update(Conversation)
      .set(isTenant ? { tenantLastReadId: messageId } : { landlordLastReadId: messageId })
      .where('id = :id', { id: conversation.id })
      .andWhere(isTenant ? 'tenant_last_read_id < :messageId' : 'landlord_last_read_id < :messageId', { messageId })
      .execute();
    this.gateway.emitMessageUnreadCount(user.id, await this.unreadCount(user));
  }

  private async unreadByConversation(conversations: Conversation[], user: AuthUser): Promise<Map<number, number>> {
    const result = new Map<number, number>();
    if (conversations.length === 0) {
      return result;
    }
    const qb = this.messages
      .createQueryBuilder('message')
      .select('message.conversationId', 'conversationId')
      .addSelect('COUNT(*)', 'count')
      .where('message.senderId <> :userId', { userId: user.id })
      .andWhere(
        new Brackets((where) => {
          conversations.forEach((conversation, index) => {
            const lastRead = conversation.tenantId === user.id ? conversation.tenantLastReadId : conversation.landlordLastReadId;
            where.orWhere(`(message.conversationId = :c${index} AND message.id > :r${index})`, {
              [`c${index}`]: conversation.id,
              [`r${index}`]: lastRead,
            });
          });
        }),
      )
      .groupBy('message.conversationId');
    const rows = await qb.getRawMany<{ conversationId: string | number; count: string | number }>();
    for (const row of rows) {
      result.set(Number(row.conversationId), Number(row.count));
    }
    return result;
  }

  private toView(conversation: Conversation, user: AuthUser, unread: number): ConversationView {
    const viewerIsTenant = conversation.tenantId === user.id;
    const other = viewerIsTenant ? conversation.landlord : conversation.tenant;
    const room = conversation.room;
    return {
      id: conversation.id,
      counterpart: {
        id: other.id,
        fullName: other.fullName,
        avatarUrl: other.avatarUrl,
        role: viewerIsTenant ? 'LANDLORD' : 'TENANT',
      },
      room:
        room !== null && room !== undefined
          ? { id: room.id, code: room.code, houseName: room.boardingHouse.name }
          : null,
      lastMessageAt: conversation.lastMessageAt?.toISOString() ?? null,
      lastMessagePreview: conversation.lastMessagePreview,
      unread,
    };
  }

  private toMessageView(message: ConversationMessage): MessageView {
    return {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      body: message.body,
      createdAt: message.createdAt.toISOString(),
    };
  }
}
