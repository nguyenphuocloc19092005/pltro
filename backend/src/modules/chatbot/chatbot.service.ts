import { randomUUID } from 'node:crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { formatDateVi } from '../../common/utils/date.util';
import { formatVnd } from '../../common/utils/money.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  emptyChatContext,
  type ChatMessageMetadata,
  type ChatSessionContext,
  type PendingBooking,
  type QuickReply,
  type RoomCard,
} from '../../database/chat-json.types';
import { BoardingHouse, ChatMessage, ChatSession, ServiceFee } from '../../database/entities';
import type { RoomAmenity } from '../../database/entities/room.entity';
import { ChatRole, UserRole } from '../../database/enums';
import type { AiBookingSlots, AiChatRequestBody, AiChatResult, AiSearchFilters } from './ai-contract';
import { AiClientService } from './ai-client.service';
import type { SendMessageDto } from './dto/chatbot.dto';
import { RoomSearchService } from './room-search.service';
import { BookingRuleError, ViewingBookingService } from '../appointments/viewing-booking.service';

export interface ChatMessageView {
  id: number;
  role: ChatRole;
  content: string;
  intent: string | null;
  metadata: ChatMessageMetadata | null;
  createdAt: string;
}

export interface ChatReply {
  sessionId: string;
  aiAvailable: boolean;
  message: ChatMessageView;
}

interface AssistantReply {
  content: string;
  intent: string | null;
  metadata: ChatMessageMetadata;
}

const HISTORY_FOR_AI = 10;
const PENDING_BOOKING_TTL_MS = 30 * 60 * 1000;

const CONFIRM_REPLIES: QuickReply[] = [
  { label: 'Xác nhận', payload: 'CONFIRM_BOOKING' },
  { label: 'Hủy', payload: 'CANCEL_BOOKING' },
];

const AMENITY_LABELS: Record<RoomAmenity, string> = {
  AIR_CONDITIONER: 'máy lạnh',
  WATER_HEATER: 'máy nước nóng',
  PRIVATE_WC: 'WC riêng',
  KITCHEN: 'bếp',
  BALCONY: 'ban công',
  WINDOW: 'cửa sổ',
  FRIDGE: 'tủ lạnh',
  WASHING_MACHINE: 'máy giặt',
  BED: 'giường',
  WARDROBE: 'tủ quần áo',
  LOFT: 'gác lửng',
  PARKING: 'chỗ để xe',
  FREE_HOURS: 'giờ giấc tự do',
};

const WEEKDAYS_VI = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** Current Vietnam time as ISO string with +07:00 offset (no milliseconds). */
function vietnamNowIso(): string {
  return `${new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 19)}+07:00`;
}

function weekdayOf(date: string): string {
  return WEEKDAYS_VI[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

/**
 * Dialog manager. The AI service only understands the message (intent + entities + policy answers);
 * every action touching data (search, booking) and every reply about rooms is produced here from the DB.
 */
@Injectable()
export class ChatbotService {
  private readonly logger = new Logger(ChatbotService.name);

  constructor(
    @InjectRepository(ChatSession) private readonly sessions: Repository<ChatSession>,
    @InjectRepository(ChatMessage) private readonly messages: Repository<ChatMessage>,
    @InjectRepository(BoardingHouse) private readonly houses: Repository<BoardingHouse>,
    @InjectRepository(ServiceFee) private readonly serviceFees: Repository<ServiceFee>,
    private readonly aiClient: AiClientService,
    private readonly roomSearch: RoomSearchService,
    private readonly booking: ViewingBookingService,
  ) {}

  async handleMessage(dto: SendMessageDto, user: AuthUser | null): Promise<ChatReply> {
    const session = await this.getOrCreateSession(dto.sessionId, user);
    this.expireStalePendingBooking(session.context);

    // History is read before saving the new message so it is not sent twice to the AI.
    const history = await this.recentHistory(session.id);
    await this.messages.save(
      this.messages.create({ sessionId: session.id, role: ChatRole.USER, content: dto.message, intent: null, metadata: null }),
    );

    let reply: AssistantReply;
    if (dto.payload === 'CONFIRM_BOOKING') {
      reply = await this.confirmBooking(session.context, user);
    } else if (dto.payload === 'CANCEL_BOOKING') {
      reply = this.cancelBooking(session.context);
    } else {
      const aiResult = await this.aiClient.chat(await this.buildAiRequest(session, dto, history));
      reply = aiResult === null ? this.fallbackReply() : await this.dispatch(aiResult, session.context, user);
    }

    const saved = await this.messages.save(
      this.messages.create({
        sessionId: session.id,
        role: ChatRole.ASSISTANT,
        content: reply.content,
        intent: reply.intent,
        metadata: reply.metadata,
      }),
    );
    session.lastActiveAt = new Date();
    await this.sessions.save(session);

    return { sessionId: session.id, aiAvailable: this.aiClient.isAvailable, message: this.toView(saved) };
  }

  async getHistory(sessionId: string, user: AuthUser | null): Promise<ChatMessageView[]> {
    const session = await this.sessions.findOne({ where: { id: sessionId } });
    if (session === null || !this.canAccess(session, user)) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }
    const rows = await this.messages.find({ where: { sessionId }, order: { id: 'ASC' }, take: 200 });
    return rows.map((row) => this.toView(row));
  }

  // ---------------------------------------------------------------- dispatch

  private async dispatch(ai: AiChatResult, context: ChatSessionContext, user: AuthUser | null): Promise<AssistantReply> {
    switch (ai.intent) {
      case 'SEARCH_ROOM':
        return this.handleSearch(ai, context);
      case 'BOOK_VIEWING':
        return this.handleBookingSlots(ai.booking, context, user, ai.engine);
      case 'CONFIRM':
        return context.pendingBooking?.awaitingConfirmation === true
          ? this.confirmBooking(context, user)
          : this.textReply('Bạn muốn mình hỗ trợ gì tiếp theo? Bạn có thể tìm phòng hoặc đặt lịch xem phòng.', 'CONFIRM', ai.engine);
      case 'CANCEL':
        return this.cancelBooking(context);
      case 'GREETING':
      case 'ASK_POLICY':
      case 'OTHER':
        return {
          content: ai.reply ?? 'Mình chưa có câu trả lời cho câu hỏi này, bạn vui lòng liên hệ chủ trọ nhé.',
          intent: ai.intent,
          metadata: { engine: ai.engine, sources: ai.sources },
        };
    }
  }

  private async handleSearch(ai: AiChatResult, context: ChatSessionContext): Promise<AssistantReply> {
    const filters = ai.searchFilters;
    if (filters === null || this.isEmptyFilters(filters)) {
      return this.textReply(
        'Bạn muốn tìm phòng khoảng giá bao nhiêu và ở khu vực nào? Ví dụ: "Phòng dưới 3 triệu gần ĐH Nguyễn Tất Thành, có máy lạnh".',
        'SEARCH_ROOM',
        ai.engine,
      );
    }

    const result = await this.roomSearch.search(filters);
    const criteria = this.describeFilters(filters);
    if (result.rooms.length === 0) {
      context.lastResultRoomIds = [];
      return this.textReply(
        `Mình chưa tìm thấy phòng trống phù hợp (${criteria}). Bạn thử nới khoảng giá, bớt tiện ích hoặc đổi khu vực nhé.`,
        'SEARCH_ROOM',
        ai.engine,
      );
    }

    context.lastResultRoomIds = result.rooms.map((room) => room.roomId);
    const lines = result.rooms.map((room, index) => this.describeRoom(room, index + 1));
    const nearby = result.locationMode === 'distance' && result.radiusKm !== null ? ` trong bán kính ${result.radiusKm} km` : '';
    return {
      content:
        `Mình tìm được ${result.rooms.length} phòng phù hợp (${criteria})${nearby}:\n${lines.join('\n')}\n\n` +
        'Bạn muốn xem phòng nào? Ví dụ: "Đặt lịch xem phòng số 1 lúc 15h mai".',
      intent: 'SEARCH_ROOM',
      metadata: { engine: ai.engine, rooms: result.rooms },
    };
  }

  // ---------------------------------------------------------------- booking flow

  private async handleBookingSlots(
    slots: AiBookingSlots | null,
    context: ChatSessionContext,
    user: AuthUser | null,
    engine: 'llm' | 'rules',
  ): Promise<AssistantReply> {
    const pending: PendingBooking = context.pendingBooking ?? {
      roomId: null,
      roomCode: null,
      houseName: null,
      date: null,
      time: null,
      awaitingConfirmation: false,
      updatedAt: new Date().toISOString(),
    };

    // 1. Resolve the room from "phòng số 2" (index in last results) or an explicit code.
    if (slots !== null && (slots.resultIndex !== null || slots.roomCode !== null)) {
      const resolved = await this.resolveRoom(slots, context);
      if (resolved === null) {
        context.pendingBooking = { ...pending, updatedAt: new Date().toISOString() };
        return this.textReply(
          slots.roomCode !== null
            ? `Mình chưa xác định được phòng ${slots.roomCode}. Bạn tìm phòng trước rồi chọn theo số thứ tự giúp mình nhé.`
            : 'Số thứ tự phòng không có trong kết quả tìm kiếm gần nhất. Bạn kiểm tra lại giúp mình nhé.',
          'BOOK_VIEWING',
          engine,
        );
      }
      pending.roomId = resolved.roomId;
      pending.roomCode = resolved.roomCode;
      pending.houseName = resolved.houseName;
    }
    pending.date = slots?.date ?? pending.date;
    pending.time = slots?.time ?? pending.time;
    pending.awaitingConfirmation = false;
    pending.updatedAt = new Date().toISOString();
    context.pendingBooking = pending;

    // 2. Ask for whatever is still missing, one question at a time.
    if (user === null) {
      return {
        content: 'Bạn cần đăng nhập để đặt lịch xem phòng. Đăng nhập xong bạn quay lại khung chat, mình sẽ giữ thông tin đã nhập.',
        intent: 'BOOK_VIEWING',
        metadata: { engine, quickReplies: [{ label: 'Đăng nhập', payload: 'LOGIN' }] },
      };
    }
    if (user.role !== UserRole.TENANT) {
      context.pendingBooking = null;
      return this.textReply('Chỉ tài khoản người thuê mới đặt lịch xem phòng được.', 'BOOK_VIEWING', engine);
    }
    if (pending.roomId === null) {
      const options = await this.roomSearch.findCardsByIds(context.lastResultRoomIds);
      return options.length > 0
        ? {
            content: `Bạn muốn xem phòng nào?\n${options.map((room, index) => this.describeRoom(room, index + 1)).join('\n')}`,
            intent: 'BOOK_VIEWING',
            metadata: { engine, rooms: options },
          }
        : this.textReply('Bạn muốn xem phòng nào? Hãy tìm phòng trước, ví dụ: "Tìm phòng dưới 3 triệu ở Quận 7".', 'BOOK_VIEWING', engine);
    }
    if (pending.date === null) {
      return this.textReply(`Bạn muốn xem phòng ${pending.roomCode ?? ''} vào ngày nào?`, 'BOOK_VIEWING', engine);
    }
    if (pending.time === null) {
      return this.textReply('Mấy giờ thì tiện cho bạn? (từ 07:00 đến 20:30)', 'BOOK_VIEWING', engine);
    }

    // 3. Everything collected: validate early, then ask for explicit confirmation.
    try {
      this.booking.validateSchedule(pending.date, pending.time);
    } catch (error) {
      if (error instanceof BookingRuleError) {
        pending.time = null;
        return this.textReply(error.message, 'BOOK_VIEWING', engine);
      }
      throw error;
    }
    pending.awaitingConfirmation = true;
    return {
      content:
        `Bạn xác nhận đặt lịch xem phòng ${pending.roomCode ?? ''} (${pending.houseName ?? ''}) ` +
        `lúc ${pending.time} ${weekdayOf(pending.date)}, ${formatDateVi(pending.date)}?`,
      intent: 'BOOK_VIEWING',
      metadata: { engine, quickReplies: CONFIRM_REPLIES },
    };
  }

  private async confirmBooking(context: ChatSessionContext, user: AuthUser | null): Promise<AssistantReply> {
    const pending = context.pendingBooking;
    if (pending === null || !pending.awaitingConfirmation || pending.roomId === null || pending.date === null || pending.time === null) {
      return this.textReply('Hiện không có lịch xem phòng nào đang chờ xác nhận.', 'CONFIRM', 'rules');
    }
    if (user === null) {
      return {
        content: 'Bạn cần đăng nhập để hoàn tất đặt lịch.',
        intent: 'CONFIRM',
        metadata: { engine: 'rules', quickReplies: [{ label: 'Đăng nhập', payload: 'LOGIN' }] },
      };
    }

    try {
      const booked = await this.booking.book(user, pending.roomId, pending.date, pending.time);
      context.pendingBooking = null;
      return {
        content:
          `Đã gửi yêu cầu xem phòng ${booked.roomCode} (${booked.houseName}) lúc ${pending.time} ` +
          `${weekdayOf(pending.date)}, ${formatDateVi(pending.date)}. Chủ trọ sẽ xác nhận và bạn sẽ nhận được thông báo nhé!`,
        intent: 'CONFIRM',
        metadata: { engine: 'rules', appointmentId: booked.appointmentId },
      };
    } catch (error) {
      if (error instanceof BookingRuleError) {
        pending.awaitingConfirmation = false;
        pending.time = null;
        const suggestion =
          error.suggestedTimes.length > 0 ? ` Các khung giờ còn trống: ${error.suggestedTimes.join(', ')}.` : '';
        return this.textReply(`${error.message}${suggestion} Bạn chọn giờ khác giúp mình nhé.`, 'CONFIRM', 'rules');
      }
      throw error;
    }
  }

  private cancelBooking(context: ChatSessionContext): AssistantReply {
    const hadPending = context.pendingBooking !== null;
    context.pendingBooking = null;
    return this.textReply(
      hadPending ? 'Đã hủy yêu cầu đặt lịch. Bạn cần mình hỗ trợ gì thêm không?' : 'Không có yêu cầu nào để hủy.',
      'CANCEL',
      'rules',
    );
  }

  private async resolveRoom(
    slots: AiBookingSlots,
    context: ChatSessionContext,
  ): Promise<{ roomId: number; roomCode: string; houseName: string } | null> {
    const cards = await this.roomSearch.findCardsByIds(context.lastResultRoomIds);
    if (slots.resultIndex !== null) {
      const card = cards[slots.resultIndex - 1];
      return card !== undefined ? { roomId: card.roomId, roomCode: card.roomCode, houseName: card.houseName } : null;
    }
    if (slots.roomCode !== null) {
      const code = slots.roomCode.toUpperCase();
      // Room codes are only unique inside a house, so match against the rooms the user has just seen.
      const matches = cards.filter((card) => card.roomCode.toUpperCase() === code);
      return matches.length === 1
        ? { roomId: matches[0].roomId, roomCode: matches[0].roomCode, houseName: matches[0].houseName }
        : null;
    }
    return null;
  }

  // ---------------------------------------------------------------- AI request

  private async buildAiRequest(session: ChatSession, dto: SendMessageDto, history: ChatMessage[]): Promise<AiChatRequestBody> {
    const context = session.context;
    const lastResults = await this.roomSearch.findCardsByIds(context.lastResultRoomIds);
    const pending = context.pendingBooking;

    return {
      session_id: session.id,
      message: dto.message,
      history: history.map((message) => ({
        role: message.role === ChatRole.USER ? 'user' : 'assistant',
        content: message.content.slice(0, 2000),
      })),
      context: {
        boarding_house: dto.boardingHouseId !== undefined ? await this.loadHouseContext(dto.boardingHouseId) : null,
        last_search_results: lastResults.map((room, index) => ({
          index: index + 1,
          room_id: room.roomId,
          room_code: room.roomCode,
          house_name: room.houseName,
          price: room.price,
        })),
        pending_booking:
          pending !== null ? { room_id: pending.roomId, room_code: pending.roomCode, date: pending.date, time: pending.time } : null,
      },
      now: vietnamNowIso(),
    };
  }

  private async loadHouseContext(houseId: number): Promise<AiChatRequestBody['context']['boarding_house']> {
    const house = await this.houses.findOne({ where: { id: houseId } });
    if (house === null) {
      return null;
    }
    const fees = await this.serviceFees.find({ where: { boardingHouseId: houseId, isActive: true }, order: { id: 'ASC' } });
    return {
      id: house.id,
      name: house.name,
      address: house.addressLine,
      rules: house.rules,
      services: fees.map((fee) => ({ name: fee.name, charge_type: fee.chargeType, unit_price: fee.unitPrice, unit: fee.unit })),
    };
  }

  // ---------------------------------------------------------------- sessions & helpers

  private async getOrCreateSession(sessionId: string | undefined, user: AuthUser | null): Promise<ChatSession> {
    if (sessionId !== undefined) {
      const existing = await this.sessions.findOne({ where: { id: sessionId } });
      if (existing !== null && this.canAccess(existing, user)) {
        if (existing.userId === null && user !== null) {
          existing.userId = user.id; // guest logged in: keep the conversation
        }
        existing.context = { ...emptyChatContext(), ...existing.context };
        return existing;
      }
    }
    return this.sessions.save(
      this.sessions.create({
        id: randomUUID(),
        userId: user?.id ?? null,
        context: emptyChatContext(),
        lastActiveAt: new Date(),
      }),
    );
  }

  private canAccess(session: ChatSession, user: AuthUser | null): boolean {
    return session.userId === null || (user !== null && (session.userId === user.id || user.role === UserRole.ADMIN));
  }

  private async recentHistory(sessionId: string): Promise<ChatMessage[]> {
    const rows = await this.messages.find({ where: { sessionId }, order: { id: 'DESC' }, take: HISTORY_FOR_AI });
    return rows.reverse();
  }

  private expireStalePendingBooking(context: ChatSessionContext): void {
    const pending = context.pendingBooking;
    if (pending !== null && Date.now() - new Date(pending.updatedAt).getTime() > PENDING_BOOKING_TTL_MS) {
      context.pendingBooking = null;
    }
  }

  private fallbackReply(): AssistantReply {
    this.logger.warn('Answering with fallback: AI service unavailable');
    return {
      content:
        'Trợ lý AI đang tạm bận, bạn thử lại sau ít phút nhé. Trong lúc chờ, bạn có thể dùng bộ lọc ở trang "Tìm phòng" ' +
        'hoặc xem nội quy trong trang chi tiết dãy trọ.',
      intent: null,
      metadata: { engine: 'fallback' },
    };
  }

  private textReply(content: string, intent: string, engine: 'llm' | 'rules'): AssistantReply {
    return { content, intent, metadata: { engine } };
  }

  private isEmptyFilters(filters: AiSearchFilters): boolean {
    return (
      filters.minPrice === null &&
      filters.maxPrice === null &&
      filters.locationText === null &&
      filters.amenities.length === 0 &&
      filters.minArea === null &&
      filters.occupants === null
    );
  }

  private describeFilters(filters: AiSearchFilters): string {
    const parts: string[] = [];
    if (filters.minPrice !== null && filters.maxPrice !== null) {
      parts.push(`giá ${formatVnd(filters.minPrice)} - ${formatVnd(filters.maxPrice)}`);
    } else if (filters.maxPrice !== null) {
      parts.push(`giá dưới ${formatVnd(filters.maxPrice)}`);
    } else if (filters.minPrice !== null) {
      parts.push(`giá từ ${formatVnd(filters.minPrice)}`);
    }
    if (filters.locationText !== null) {
      parts.push(`khu vực ${filters.locationText}`);
    }
    if (filters.minArea !== null) {
      parts.push(`từ ${filters.minArea} m²`);
    }
    if (filters.occupants !== null) {
      parts.push(`ở được ${filters.occupants} người`);
    }
    if (filters.amenities.length > 0) {
      parts.push(`có ${filters.amenities.map((amenity) => AMENITY_LABELS[amenity]).join(', ')}`);
    }
    return parts.join(', ');
  }

  private describeRoom(room: RoomCard, index: number): string {
    const distance = room.distanceKm !== null ? ` - cách ${room.distanceKm} km` : '';
    return `${index}. Phòng ${room.roomCode} - ${room.houseName} - ${formatVnd(room.price)}/tháng - ${room.areaM2} m²${distance}`;
  }

  private toView(message: ChatMessage): ChatMessageView {
    return {
      id: message.id,
      role: message.role,
      content: message.content,
      intent: message.intent,
      metadata: message.metadata,
      createdAt: message.createdAt.toISOString(),
    };
  }
}
