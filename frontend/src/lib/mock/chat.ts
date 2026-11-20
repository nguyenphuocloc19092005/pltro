import { haversineKm } from '../format';
import type { ChatMessage } from '../types';
import { MOCK_ROOMS, REFERENCE_POINT } from './rooms';

let counter = 0;
const nextId = (): string => `mock-${Date.now()}-${counter++}`;

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();
}

/**
 * Offline stand-in for POST /api/chatbot/messages so the widget can be tested without the backend.
 * Only covers the demo paths: search by budget, a policy question, and the booking confirmation.
 */
export function mockAssistantReply(text: string, payload?: 'CONFIRM_BOOKING' | 'CANCEL_BOOKING'): ChatMessage {
  if (payload === 'CONFIRM_BOOKING') {
    return {
      id: nextId(),
      role: 'ASSISTANT',
      content: 'Đã gửi yêu cầu xem phòng A101 (Nhà trọ An Phú) lúc 15:00 ngày mai. Chủ trọ sẽ xác nhận và bạn sẽ nhận được thông báo nhé!',
    };
  }
  if (payload === 'CANCEL_BOOKING') {
    return { id: nextId(), role: 'ASSISTANT', content: 'Đã hủy yêu cầu đặt lịch. Bạn cần mình hỗ trợ gì thêm không?' };
  }

  const folded = normalize(text);

  if (/dat lich|xem phong|hen xem/.test(folded)) {
    return {
      id: nextId(),
      role: 'ASSISTANT',
      content: 'Bạn xác nhận đặt lịch xem phòng A101 (Nhà trọ An Phú) lúc 15:00 ngày mai?',
      quickReplies: [
        { label: 'Xác nhận', payload: 'CONFIRM_BOOKING' },
        { label: 'Hủy', payload: 'CANCEL_BOOKING' },
      ],
    };
  }

  const budget = /(\d+(?:[.,]\d+)?)\s*(?:tr|trieu|cu)/.exec(folded);
  if (budget !== null || /tim|phong|thue/.test(folded)) {
    const maxPrice = budget !== null ? Number(budget[1].replace(',', '.')) * 1_000_000 : Number.POSITIVE_INFINITY;
    const rooms = MOCK_ROOMS.filter((room) => room.price <= maxPrice)
      .map((room) => ({ room, distance: haversineKm(REFERENCE_POINT, room) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3);
    if (rooms.length === 0) {
      return { id: nextId(), role: 'ASSISTANT', content: 'Mình chưa tìm thấy phòng trống phù hợp. Bạn thử nới khoảng giá nhé.' };
    }
    return {
      id: nextId(),
      role: 'ASSISTANT',
      content: `Mình tìm được ${rooms.length} phòng gần ${REFERENCE_POINT.label} phù hợp với bạn:`,
      rooms: rooms.map(({ room, distance }) => ({
        roomId: room.id,
        roomCode: room.code,
        houseName: room.houseName,
        price: room.price,
        areaM2: room.areaM2,
        distanceKm: Math.round(distance * 10) / 10,
      })),
    };
  }

  if (/dien|nuoc|coc|noi quy|gio giac/.test(folded)) {
    return {
      id: nextId(),
      role: 'ASSISTANT',
      content:
        'Tiền điện tính theo đồng hồ: (chỉ số mới - chỉ số cũ) x đơn giá, từ 3.500 đến 4.000 ₫/kWh tùy dãy trọ. ' +
        'Nước tính theo người (80.000 - 120.000 ₫/tháng) hoặc theo khối. Đơn giá cụ thể có trong trang chi tiết từng phòng.',
    };
  }

  return {
    id: nextId(),
    role: 'ASSISTANT',
    content: 'Mình có thể tìm phòng theo giá và khu vực, giải đáp nội quy, chi phí, hoặc đặt lịch xem phòng giúp bạn.',
  };
}
