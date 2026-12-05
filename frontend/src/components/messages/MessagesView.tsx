'use client';

import { ArrowLeft, MessageCircle, SendHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ApiError } from '@/lib/api/client';
import { MAX_MESSAGE_LENGTH, messagesApi, type Conversation, type DirectMessage } from '@/lib/api/messages';
import { useAuth } from '@/lib/auth/AuthProvider';
import { onRealtimeMessage } from '@/lib/realtime';

interface MessagesViewProps {
  /** Thread to open first, from ?c= (e.g. after "Nhắn tin cho chủ trọ" on a room page). */
  initialConversationId: number | null;
  /** Base path used to keep ?c= in the address bar in sync. */
  basePath: '/toi/tin-nhan' | '/chu-tro/tin-nhan';
  className?: string;
}

const TENANT_STARTERS = ['Phòng này còn trống không ạ?', 'Cho em hỏi tiền điện nước tính thế nào ạ?', 'Em muốn hẹn xem phòng ạ.'];

const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
const shortDayFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' });

function sameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

/** List timestamp: time today, otherwise dd/mm. */
function listTime(iso: string | null): string {
  if (iso === null) return '';
  const date = new Date(iso);
  return sameDay(date, new Date()) ? timeFormat.format(date) : shortDayFormat.format(date);
}

function dayLabel(date: Date): string {
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (sameDay(date, today)) return 'Hôm nay';
  if (sameDay(date, yesterday)) return 'Hôm qua';
  return dayFormat.format(date);
}

function Avatar({ conversation, size = 'md' }: { conversation: Conversation; size?: 'sm' | 'md' }) {
  const dimension = size === 'sm' ? 'size-9 text-sm' : 'size-10';
  if (conversation.counterpart.avatarUrl !== null) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Google avatar URL
      <img
        src={conversation.counterpart.avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        className={`${dimension} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span className={`${dimension} flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand`}>
      {conversation.counterpart.fullName.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** Two-pane inbox shared by tenants and landlords; new messages arrive over the notifications socket. */
export function MessagesView({ initialConversationId, basePath, className = '' }: MessagesViewProps) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<number | null>(initialConversationId);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const activeIdRef = useRef<number | null>(activeId);

  useEffect(() => {
    activeIdRef.current = activeId;
    window.history.replaceState(null, '', activeId === null ? basePath : `${basePath}?c=${activeId}`);
  }, [activeId, basePath]);

  const isTenant = user?.role === 'TENANT';
  const active = conversations?.find((conversation) => conversation.id === activeId) ?? null;

  const loadList = useCallback(async (): Promise<Conversation[]> => {
    const list = await messagesApi.list();
    setConversations((current) => {
      // Keep a just-opened thread that has no messages yet (the API lists only threads with messages).
      const pending = (current ?? []).filter(
        (conversation) => conversation.lastMessageAt === null && !list.some((item) => item.id === conversation.id),
      );
      return [...pending, ...list];
    });
    return list;
  }, []);

  // Inbox + the thread from ?c=.
  useEffect(() => {
    let cancelled = false;
    loadList()
      .then(async (list) => {
        if (cancelled || initialConversationId === null || list.some((item) => item.id === initialConversationId)) {
          return;
        }
        const opened = await messagesApi.get(initialConversationId);
        if (!cancelled) {
          setConversations((current) => [opened, ...(current ?? []).filter((item) => item.id !== opened.id)]);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setListError(caught instanceof ApiError ? caught.message : 'Không tải được tin nhắn');
      });
    return () => {
      cancelled = true;
    };
  }, [initialConversationId, loadList]);

  // Messages of the selected thread (also marks it read on the server).
  useEffect(() => {
    if (activeId === null) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setThreadLoading(true);
    setThreadError(null);
    setMessages([]);
    setHasMore(false);
    setSendError(null);
    stickToBottom.current = true;
    messagesApi
      .messages(activeId)
      .then((page) => {
        if (cancelled) return;
        setMessages(page.items);
        setHasMore(page.hasMore);
        setConversations((current) =>
          (current ?? []).map((conversation) => (conversation.id === activeId ? { ...conversation, unread: 0 } : conversation)),
        );
      })
      .catch((caught: unknown) => {
        if (!cancelled) setThreadError(caught instanceof ApiError ? caught.message : 'Không tải được cuộc trò chuyện');
      })
      .finally(() => {
        if (!cancelled) setThreadLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  // Live messages: append to the open thread, bump the inbox otherwise.
  useEffect(
    () =>
      onRealtimeMessage((message) => {
        const isOpen = message.conversationId === activeIdRef.current;
        if (isOpen) {
          setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message]));
          if (message.senderId !== user?.id) {
            void messagesApi.read(message.conversationId).catch(() => undefined);
          }
        }
        setConversations((current) => {
          if (current === null) return current;
          const target = current.find((conversation) => conversation.id === message.conversationId);
          if (target === undefined) {
            void loadList().catch(() => undefined);
            return current;
          }
          const updated: Conversation = {
            ...target,
            lastMessageAt: message.createdAt,
            lastMessagePreview: message.body.replace(/\s+/g, ' ').slice(0, 120),
            unread: isOpen || message.senderId === user?.id ? 0 : target.unread + 1,
          };
          return [updated, ...current.filter((conversation) => conversation.id !== message.conversationId)];
        });
      }),
    [loadList, user?.id],
  );

  // Keep the view pinned to the newest message unless the user scrolled up to read older ones.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (element !== null && stickToBottom.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages]);

  const loadOlder = async (): Promise<void> => {
    if (activeId === null || messages.length === 0) return;
    const element = scrollRef.current;
    const previousHeight = element?.scrollHeight ?? 0;
    stickToBottom.current = false;
    try {
      const page = await messagesApi.messages(activeId, messages[0].id);
      setMessages((current) => [...page.items, ...current]);
      setHasMore(page.hasMore);
      // Keep the same message under the reader's eyes after prepending.
      requestAnimationFrame(() => {
        if (element !== null) element.scrollTop = element.scrollHeight - previousHeight;
      });
    } catch {
      setThreadError('Không tải được tin nhắn cũ');
    }
  };

  const send = async (body: string): Promise<void> => {
    const text = body.trim();
    if (activeId === null || text === '' || sending) return;
    setSending(true);
    setSendError(null);
    stickToBottom.current = true;
    try {
      const message = await messagesApi.send(activeId, text);
      setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message]));
      setDraft('');
      setConversations((current) => {
        if (current === null) return current;
        const target = current.find((conversation) => conversation.id === activeId);
        if (target === undefined) return current;
        return [
          { ...target, lastMessageAt: message.createdAt, lastMessagePreview: text.slice(0, 120), unread: 0 },
          ...current.filter((conversation) => conversation.id !== activeId),
        ];
      });
    } catch (caught) {
      setSendError(caught instanceof ApiError ? caught.message : 'Gửi không thành công, thử lại');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    void send(draft);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    // Enter sends, Shift+Enter adds a line (ignored while an IME is composing Vietnamese text).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(draft);
    }
  };

  return (
    <div className={`flex min-h-0 overflow-hidden ${className}`}>
      {/* Inbox */}
      <aside
        className={`w-full shrink-0 flex-col border-r border-line md:flex md:w-80 ${activeId !== null ? 'hidden' : 'flex'}`}
        aria-label="Danh sách cuộc trò chuyện"
      >
        <h1 className="border-b border-line px-5 py-4 text-lg font-semibold">Tin nhắn</h1>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {listError !== null && <p className="m-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{listError}</p>}
          {conversations === null && listError === null && (
            <div className="space-y-2 p-4">
              {[0, 1, 2].map((index) => (
                <div key={index} className="h-16 animate-pulse rounded-xl bg-surface" />
              ))}
            </div>
          )}
          {conversations !== null && conversations.length === 0 && (
            <div className="p-6 text-sm text-ink-soft">
              <MessageCircle className="mb-2 size-6 text-ink-faint" aria-hidden />
              {isTenant ? (
                <>
                  Chưa có tin nhắn. Mở một phòng bạn quan tâm và bấm <span className="font-medium text-ink">Nhắn tin cho chủ trọ</span>.
                  <Link href="/tim-phong" className="mt-3 block font-medium text-brand hover:underline">
                    Tìm phòng
                  </Link>
                </>
              ) : (
                'Chưa có tin nhắn. Người thuê sẽ nhắn từ trang chi tiết phòng của bạn.'
              )}
            </div>
          )}
          {conversations !== null && conversations.length > 0 && (
            <ul>
              {conversations.map((conversation) => {
                const selected = conversation.id === activeId;
                return (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(conversation.id)}
                      aria-current={selected ? 'true' : undefined}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                        selected ? 'bg-brand-soft' : 'hover:bg-surface'
                      }`}
                    >
                      <Avatar conversation={conversation} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={`truncate text-sm ${conversation.unread > 0 ? 'font-semibold' : 'font-medium'}`}>
                            {conversation.counterpart.fullName}
                          </span>
                          <span className="shrink-0 text-xs text-ink-faint">{listTime(conversation.lastMessageAt)}</span>
                        </span>
                        {conversation.room !== null && (
                          <span className="block truncate text-xs text-ink-faint">
                            Phòng {conversation.room.code}, {conversation.room.houseName}
                          </span>
                        )}
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span className={`truncate text-sm ${conversation.unread > 0 ? 'text-ink' : 'text-ink-soft'}`}>
                            {conversation.lastMessagePreview ?? 'Bắt đầu cuộc trò chuyện'}
                          </span>
                          {conversation.unread > 0 && (
                            <span className="tabular shrink-0 rounded-full bg-brand px-1.5 text-xs font-semibold leading-5 text-white">
                              {conversation.unread}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Thread */}
      <section className={`min-w-0 flex-1 flex-col ${activeId === null ? 'hidden md:flex' : 'flex'}`} aria-label="Cuộc trò chuyện">
        {activeId === null && (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-sm text-ink-soft">
            <MessageCircle className="size-8 text-ink-faint" aria-hidden />
            Chọn một cuộc trò chuyện để xem tin nhắn.
          </div>
        )}

        {activeId !== null && (
          <>
            <header className="flex items-center gap-3 border-b border-line px-4 py-3">
              <button
                type="button"
                onClick={() => setActiveId(null)}
                className="rounded-full p-2 text-ink-soft hover:bg-surface md:hidden"
                aria-label="Quay lại danh sách"
              >
                <ArrowLeft className="size-5" />
              </button>
              {active !== null && <Avatar conversation={active} size="sm" />}
              <div className="min-w-0">
                <p className="truncate font-semibold">{active?.counterpart.fullName ?? 'Đang tải…'}</p>
                {active !== null && (
                  <p className="truncate text-xs text-ink-soft">
                    {active.counterpart.role === 'LANDLORD' ? 'Chủ trọ' : 'Người thuê'}
                    {active.room !== null && (
                      <>
                        {', hỏi về '}
                        <Link href={`/phong/${active.room.id}`} className="font-medium text-brand hover:underline">
                          phòng {active.room.code}, {active.room.houseName}
                        </Link>
                      </>
                    )}
                  </p>
                )}
              </div>
            </header>

            <div
              ref={scrollRef}
              onScroll={(event) => {
                const element = event.currentTarget;
                stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
              }}
              className="min-h-0 flex-1 overflow-y-auto bg-surface/50 px-4 py-4"
              aria-live="polite"
            >
              {hasMore && (
                <div className="mb-3 text-center">
                  <button
                    type="button"
                    onClick={() => void loadOlder()}
                    className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium hover:border-ink"
                  >
                    Xem tin cũ hơn
                  </button>
                </div>
              )}
              {threadLoading && <p className="text-center text-sm text-ink-soft">Đang tải tin nhắn…</p>}
              {threadError !== null && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{threadError}</p>}
              {!threadLoading && threadError === null && messages.length === 0 && (
                <div className="mx-auto max-w-sm py-10 text-center text-sm text-ink-soft">
                  <p>Chưa có tin nhắn nào. Hãy gửi lời chào đầu tiên.</p>
                  {isTenant && (
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {TENANT_STARTERS.map((starter) => (
                        <button
                          key={starter}
                          type="button"
                          onClick={() => void send(starter)}
                          disabled={sending}
                          className="rounded-full border border-line bg-white px-3 py-1.5 text-xs text-ink hover:border-ink"
                        >
                          {starter}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <ol className="space-y-1.5">
                {messages.map((message, index) => {
                  const mine = message.senderId === user?.id;
                  const date = new Date(message.createdAt);
                  const previous = index > 0 ? messages[index - 1] : null;
                  const newDay = previous === null || !sameDay(new Date(previous.createdAt), date);
                  return (
                    <li key={message.id}>
                      {newDay && (
                        <p className="my-3 text-center text-xs font-medium text-ink-faint">{dayLabel(date)}</p>
                      )}
                      <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                            mine ? 'rounded-br-md bg-brand text-white' : 'rounded-bl-md border border-line bg-white'
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{message.body}</p>
                          <p className={`mt-0.5 text-right text-[11px] ${mine ? 'text-white/70' : 'text-ink-faint'}`}>
                            {timeFormat.format(date)}
                          </p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>

            <form onSubmit={handleSubmit} className="border-t border-line bg-white p-3">
              {sendError !== null && <p className="mb-2 text-xs text-danger">{sendError}</p>}
              <div className="flex items-end gap-2">
                <label htmlFor="message-draft" className="sr-only">
                  Nội dung tin nhắn
                </label>
                <textarea
                  id="message-draft"
                  rows={1}
                  value={draft}
                  maxLength={MAX_MESSAGE_LENGTH}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Nhập tin nhắn, Enter để gửi"
                  className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-line px-4 py-2.5 text-sm outline-none placeholder:text-ink-faint focus:border-ink"
                />
                <button
                  type="submit"
                  disabled={sending || draft.trim() === ''}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
                  aria-label="Gửi"
                >
                  <SendHorizontal className="size-5" aria-hidden />
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
