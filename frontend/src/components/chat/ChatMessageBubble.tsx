import Link from 'next/link';
import { formatDistance, formatVnd } from '@/lib/format';
import type { ChatMessage, ChatQuickReply } from '@/lib/types';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  /** Quick replies are only clickable on the latest assistant message. */
  interactive: boolean;
  onQuickReply: (reply: ChatQuickReply) => void;
}

export function ChatMessageBubble({ message, interactive, onQuickReply }: ChatMessageBubbleProps) {
  const isUser = message.role === 'USER';

  return (
    <div className={`flex flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}>
      <p
        className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
          isUser ? 'rounded-br-md bg-brand text-white' : 'rounded-bl-md bg-surface text-ink'
        }`}
      >
        {message.content}
      </p>

      {message.rooms !== undefined && message.rooms.length > 0 && (
        <ol className="w-[85%] space-y-1.5">
          {message.rooms.map((room, index) => (
            <li key={room.roomId} className="relative flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 hover:border-ink">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-semibold">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  <Link href={`/phong/${room.roomId}`} className="after:absolute after:inset-0 after:rounded-xl">
                    Phòng {room.roomCode}, {room.houseName}
                  </Link>
                </p>
                <p className="text-xs text-ink-soft">
                  {room.areaM2} m²{room.distanceKm !== null ? `, cách ${formatDistance(room.distanceKm)}` : ''}
                </p>
              </div>
              <span className="tabular shrink-0 text-sm font-semibold">{formatVnd(room.price)}</span>
            </li>
          ))}
        </ol>
      )}

      {interactive && message.quickReplies !== undefined && message.quickReplies.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {message.quickReplies.map((reply, index) => (
            <button
              key={reply.payload}
              type="button"
              onClick={() => onQuickReply(reply)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                index === 0 ? 'bg-ink text-white hover:bg-ink/90' : 'border border-line hover:border-ink'
              }`}
            >
              {reply.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
