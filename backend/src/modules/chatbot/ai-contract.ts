/**
 * Contract with the FastAPI service (ai-service/app/schemas.py).
 * Requests are sent in snake_case; responses are validated at runtime because they cross a process boundary.
 */
import { ROOM_AMENITIES, type RoomAmenity } from '../../database/entities/room.entity';

export const AI_INTENTS = ['GREETING', 'ASK_POLICY', 'SEARCH_ROOM', 'BOOK_VIEWING', 'CONFIRM', 'CANCEL', 'OTHER'] as const;
export type AiIntent = (typeof AI_INTENTS)[number];

export interface AiChatRequestBody {
  session_id: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: {
    boarding_house: {
      id: number;
      name: string;
      address: string;
      rules: string | null;
      services: Array<{ name: string; charge_type: string; unit_price: number; unit: string }>;
    } | null;
    last_search_results: Array<{ index: number; room_id: number; room_code: string; house_name: string; price: number }>;
    pending_booking: { room_id: number | null; room_code: string | null; date: string | null; time: string | null } | null;
  };
  /** Vietnam local time, e.g. 2026-11-19T18:00:00+07:00 */
  now: string;
}

export interface AiSearchFilters {
  minPrice: number | null;
  maxPrice: number | null;
  locationText: string | null;
  amenities: RoomAmenity[];
  minArea: number | null;
  occupants: number | null;
}

export interface AiBookingSlots {
  roomCode: string | null;
  resultIndex: number | null;
  date: string | null;
  time: string | null;
}

export interface AiChatResult {
  intent: AiIntent;
  confidence: number;
  reply: string | null;
  searchFilters: AiSearchFilters | null;
  booking: AiBookingSlots | null;
  sources: string[];
  engine: 'llm' | 'rules';
}

export class AiContractError extends Error {}

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const optionalString = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

const optionalNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const isIntent = (value: unknown): value is AiIntent =>
  typeof value === 'string' && (AI_INTENTS as readonly string[]).includes(value);

const isAmenity = (value: unknown): value is RoomAmenity =>
  typeof value === 'string' && (ROOM_AMENITIES as readonly string[]).includes(value);

function parseFilters(value: unknown): AiSearchFilters | null {
  if (!isRecord(value)) {
    return null;
  }
  const amenities = Array.isArray(value['amenities']) ? value['amenities'].filter(isAmenity) : [];
  return {
    minPrice: optionalNumber(value['min_price']),
    maxPrice: optionalNumber(value['max_price']),
    locationText: optionalString(value['location_text']),
    amenities,
    minArea: optionalNumber(value['min_area']),
    occupants: optionalNumber(value['occupants']),
  };
}

function parseBooking(value: unknown): AiBookingSlots | null {
  if (!isRecord(value)) {
    return null;
  }
  const date = optionalString(value['date']);
  const time = optionalString(value['time']);
  return {
    roomCode: optionalString(value['room_code']),
    resultIndex: optionalNumber(value['result_index']),
    date: date !== null && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    time: time !== null && /^\d{2}:\d{2}$/.test(time) ? time : null,
  };
}

export function parseAiChatResult(data: unknown): AiChatResult {
  if (!isRecord(data) || !isIntent(data['intent'])) {
    throw new AiContractError('Invalid AI response: missing or unknown intent');
  }
  const sources = Array.isArray(data['sources'])
    ? data['sources'].filter((item): item is string => typeof item === 'string')
    : [];
  return {
    intent: data['intent'],
    confidence: optionalNumber(data['confidence']) ?? 0,
    reply: optionalString(data['reply']),
    searchFilters: parseFilters(data['search_filters']),
    booking: parseBooking(data['booking']),
    sources,
    engine: data['engine'] === 'llm' ? 'llm' : 'rules',
  };
}
