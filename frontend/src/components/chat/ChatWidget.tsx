'use client';

import { MessageCircle, SendHorizontal, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChatMessage, ChatQuickReply } from '@/lib/types';
import { ChatMessageBubble } from './ChatMessageBubble';
import { isMockChat, sendChatMessage, type SendChatInput } from './chat-api';

const WELCOME: ChatMessage = {
  id: 'welcome',
  role: 'ASSISTANT',
  content: 'Chào bạn! Mình có thể tìm phòng theo giá và khu vực, trả lời về nội quy, chi phí, và đặt lịch xem phòng.',
};

const SUGGESTIONS = ['Phòng dưới 3 triệu có máy lạnh', 'Tiền điện nước tính thế nào?', 'Đặt lịch xem phòng A101 lúc 15h mai'];

export function ChatWidget() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, pending]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  const send = async (request: SendChatInput): Promise<void> => {
    if (pending || request.message.trim() === '') {
      return;
    }
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: 'USER', content: request.message.trim() };
    setMessages((current) => [...current, userMessage]);
    setInput('');
    setPending(true);
    try {
      const reply = await sendChatMessage({ ...request, message: request.message.trim() });
      setMessages((current) => [...current, reply]);
    } catch {
      setMessages((current) => [
        ...current,
        {
          id: `error-${Date.now()}`,
          role: 'ASSISTANT',
          content: 'Không gửi được tin nhắn. Kiểm tra kết nối mạng rồi gửi lại nhé.',
        },
      ]);
    } finally {
      setPending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void send({ message: input });
  };

  const handleQuickReply = (reply: ChatQuickReply): void => {
    if (reply.payload === 'LOGIN') {
      router.push('/dang-nhap?next=/tim-phong');
      return;
    }
    void send({ message: reply.label, payload: reply.payload });
  };

  const lastAssistantId = [...messages].reverse().find((message) => message.role === 'ASSISTANT')?.id;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-[1300] flex items-center gap-2 rounded-full bg-brand py-3 pl-4 pr-5 text-sm font-semibold text-white shadow-float transition-colors hover:bg-brand-hover max-lg:bottom-24"
      >
        <MessageCircle className="size-5" aria-hidden />
        Hỏi trợ lý
      </button>
    );
  }

  return (
    <section
      role="dialog"
      aria-label="Trợ lý PLtro"
      className="fixed bottom-6 right-6 z-[1300] flex h-[min(600px,calc(100dvh-3rem))] w-[min(400px,calc(100vw-3rem))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-float"
    >
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Trợ lý PLtro</p>
          <p className="truncate text-xs text-ink-soft">
            {isMockChat ? 'Chế độ thử nghiệm, dữ liệu mẫu' : 'Tìm phòng, hỏi nội quy, đặt lịch xem'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-full p-2 text-ink-soft hover:bg-surface hover:text-ink"
          aria-label="Đóng trợ lý"
        >
          <X className="size-5" />
        </button>
      </header>

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {messages.map((message) => (
          <ChatMessageBubble
            key={message.id}
            message={message}
            interactive={message.id === lastAssistantId && !pending}
            onQuickReply={handleQuickReply}
          />
        ))}

        {messages.length === 1 && (
          <div className="flex flex-col items-start gap-2 pt-1">
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => void send({ message: suggestion })}
                className="rounded-full border border-line px-3.5 py-2 text-left text-sm hover:border-ink"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}

        {pending && (
          <div className="flex items-center gap-1 px-1" aria-label="Trợ lý đang trả lời">
            {[0, 1, 2].map((dot) => (
              <span
                key={dot}
                className="size-1.5 animate-bounce rounded-full bg-ink-faint"
                style={{ animationDelay: `${dot * 120}ms` }}
              />
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-line p-3">
        <label className="sr-only" htmlFor="chat-input">
          Tin nhắn
        </label>
        <input
          id="chat-input"
          ref={inputRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          maxLength={1000}
          placeholder="Ví dụ: phòng dưới 3 triệu có máy lạnh"
          className="h-11 flex-1 rounded-full border border-line px-4 text-sm outline-none placeholder:text-ink-faint focus:border-ink"
        />
        <button
          type="submit"
          disabled={pending || input.trim() === ''}
          className="flex size-11 items-center justify-center rounded-full bg-brand text-white transition-colors hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
          aria-label="Gửi"
        >
          <SendHorizontal className="size-5" />
        </button>
      </form>
    </section>
  );
}
