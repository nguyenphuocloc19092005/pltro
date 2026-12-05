import { apiFetch } from './client';

export interface DirectMessage {
  id: number;
  conversationId: number;
  senderId: number;
  body: string;
  createdAt: string;
}

export interface Conversation {
  id: number;
  counterpart: { id: number; fullName: string; avatarUrl: string | null; role: 'TENANT' | 'LANDLORD' };
  room: { id: number; code: string; houseName: string } | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unread: number;
}

export interface MessagePage {
  items: DirectMessage[];
  hasMore: boolean;
}

export const MAX_MESSAGE_LENGTH = 2000;

export const messagesApi = {
  list: () => apiFetch<Conversation[]>('/api/conversations'),
  get: (id: number) => apiFetch<Conversation>(`/api/conversations/${id}`),
  unreadCount: () => apiFetch<{ count: number }>('/api/conversations/unread-count'),
  start: (roomId: number) => apiFetch<Conversation>('/api/conversations', { method: 'POST', json: { roomId } }),
  messages: (id: number, before?: number) =>
    apiFetch<MessagePage>(
      before !== undefined ? `/api/conversations/${id}/messages?before=${before}` : `/api/conversations/${id}/messages`,
    ),
  send: (id: number, body: string) =>
    apiFetch<DirectMessage>(`/api/conversations/${id}/messages`, { method: 'POST', json: { body } }),
  read: (id: number) => apiFetch<void>(`/api/conversations/${id}/read`, { method: 'POST' }),
};
