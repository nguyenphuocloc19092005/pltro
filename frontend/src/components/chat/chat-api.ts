import { apiFetch } from '@/lib/api/client';
import { mockAssistantReply } from '@/lib/mock/chat';
import type { ChatMessage, ChatQuickReply, ChatRoomCard } from '@/lib/types';

const SESSION_KEY = 'pltro.chat.session';

/** Set NEXT_PUBLIC_CHAT_MOCK=true to test the widget without the backend. */
export const isMockChat = process.env.NEXT_PUBLIC_CHAT_MOCK === 'true';

export interface SendChatInput {
  message: string;
  payload?: 'CONFIRM_BOOKING' | 'CANCEL_BOOKING';
}

interface BackendChatReply {
  sessionId: string;
  message: {
    id: number;
    content: string;
    metadata: { rooms?: ChatRoomCard[]; quickReplies?: ChatQuickReply[] } | null;
  };
}

function readSessionId(): string | undefined {
  try {
    return window.localStorage.getItem(SESSION_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function saveSessionId(sessionId: string): void {
  try {
    window.localStorage.setItem(SESSION_KEY, sessionId);
  } catch {
    // Storage can be unavailable (private mode); the conversation simply restarts next visit.
  }
}

/**
 * Sends one message to POST /api/chatbot/messages. apiFetch attaches the access token when the user
 * is logged in, which the backend needs to book viewings; guests can still search and ask questions.
 */
export async function sendChatMessage(input: SendChatInput): Promise<ChatMessage> {
  if (isMockChat) {
    await new Promise((resolve) => setTimeout(resolve, 650));
    return mockAssistantReply(input.message, input.payload);
  }

  const data = await apiFetch<BackendChatReply>('/api/chatbot/messages', {
    method: 'POST',
    json: { sessionId: readSessionId(), message: input.message, payload: input.payload },
  });
  saveSessionId(data.sessionId);
  return {
    id: String(data.message.id),
    role: 'ASSISTANT',
    content: data.message.content,
    rooms: data.message.metadata?.rooms,
    quickReplies: data.message.metadata?.quickReplies,
  };
}
