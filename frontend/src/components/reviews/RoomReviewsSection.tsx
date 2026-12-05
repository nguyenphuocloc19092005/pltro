'use client';

import { MessageSquareQuote } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getRoomReviews, type RoomReviews } from '@/lib/api/reviews';
import { Stars } from './Stars';

const INITIAL_VISIBLE = 4;

/** '2026-03' -> 'tháng 3/2026' */
function monthLabel(period: string): string {
  const [year, month] = period.split('-');
  return `tháng ${Number(month)}/${year}`;
}

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Reviews of the whole boarding house, shown on the room page. */
export function RoomReviewsSection({ roomId, houseName }: { roomId: number; houseName: string }) {
  const [data, setData] = useState<RoomReviews | null>(null);
  const [failed, setFailed] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setData(null);
    setFailed(false);
    setShowAll(false);
    getRoomReviews(roomId)
      .then(setData)
      .catch(() => setFailed(true));
  }, [roomId]);

  if (failed) {
    return null;
  }

  return (
    <section id="danh-gia" className="mt-8 scroll-mt-6">
      <h2 className="text-lg font-semibold">Đánh giá từ người thuê</h2>

      {data === null && <div className="mt-3 h-32 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

      {data !== null && data.count === 0 && (
        <div className="mt-3 flex items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-5 text-sm text-ink-soft">
          <MessageSquareQuote className="mt-0.5 size-5 shrink-0 text-ink-faint" aria-hidden />
          <p>
            {houseName} chưa có đánh giá. Chỉ người đã thuê phòng qua PLtro mới đánh giá được, nên mọi nhận xét ở đây đều
            từ người ở thật.
          </p>
        </div>
      )}

      {data !== null && data.count > 0 && data.average !== null && (
        <>
          <div className="mt-3 grid gap-6 rounded-[var(--radius-card)] border border-line p-5 sm:grid-cols-[auto_1fr]">
            <div className="flex flex-col items-start justify-center">
              <p className="tabular text-4xl font-semibold tracking-tight">{data.average.toFixed(1)}</p>
              <Stars value={data.average} size="md" className="mt-1" />
              <p className="mt-1 text-sm text-ink-soft">{data.count} đánh giá cho {houseName}</p>
            </div>
            <ul className="space-y-1.5 self-center" aria-label="Phân bố số sao">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = data.distribution[star - 1];
                const percent = data.count === 0 ? 0 : (count / data.count) * 100;
                return (
                  <li key={star} className="flex items-center gap-3 text-sm">
                    <span className="tabular w-10 shrink-0 text-ink-soft">{star} sao</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
                      <span className="block h-full rounded-full bg-amber" style={{ width: `${percent}%` }} />
                    </span>
                    <span className="tabular w-6 shrink-0 text-right text-ink-faint">{count}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <ul className="mt-5 divide-y divide-line">
            {(showAll ? data.items : data.items.slice(0, INITIAL_VISIBLE)).map((review) => (
              <li key={review.id} className="py-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="flex size-8 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">
                    {review.tenantName.charAt(0).toUpperCase()}
                  </span>
                  <span className="text-sm font-semibold">{review.tenantName}</span>
                  <Stars value={review.rating} />
                  <span className="text-xs text-ink-faint">
                    Phòng {review.roomCode}, ở từ {monthLabel(review.stayedFrom)}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{review.comment}</p>
                <p className="mt-1 text-xs text-ink-faint">{dateLabel(review.createdAt)}</p>
                {review.landlordReply !== null && (
                  <div className="mt-3 rounded-xl bg-surface px-4 py-3 text-sm">
                    <p className="text-xs font-semibold text-ink-soft">Phản hồi của chủ trọ</p>
                    <p className="mt-1 whitespace-pre-line leading-relaxed">{review.landlordReply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {data.items.length > INITIAL_VISIBLE && (
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="mt-1 rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-ink"
            >
              {showAll ? 'Thu gọn' : `Xem tất cả ${data.items.length} đánh giá`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
