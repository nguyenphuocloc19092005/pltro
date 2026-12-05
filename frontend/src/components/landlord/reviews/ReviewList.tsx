'use client';

import { MessageSquareQuote } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Stars } from '@/components/reviews/Stars';
import { ApiError } from '@/lib/api/client';
import { landlordApi, type BoardingHouseSummary } from '@/lib/api/properties';
import { landlordReviewsApi, MAX_REVIEW_LENGTH, type LandlordReview } from '@/lib/api/reviews';
import { HouseSelect } from '../HouseSelect';
import { PageHeader } from '../LandlordShell';

type Filter = 'all' | 'unanswered' | 'low';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'unanswered', label: 'Chưa phản hồi' },
  { id: 'low', label: 'Từ 3 sao trở xuống' },
];

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function ReplyForm({ review, onSaved }: { review: LandlordReview; onSaved: (updated: LandlordReview) => void }) {
  const [editing, setEditing] = useState(review.landlordReply === null);
  const [text, setText] = useState(review.landlordReply ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updated = await landlordReviewsApi.reply(review.id, text.trim());
      onSaved(updated);
      setEditing(updated.landlordReply === null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Lưu phản hồi không thành công');
    } finally {
      setSaving(false);
    }
  };

  if (!editing && review.landlordReply !== null) {
    return (
      <div className="mt-3 rounded-xl bg-surface px-4 py-3 text-sm">
        <p className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-soft">
          Phản hồi của bạn
          <button type="button" onClick={() => setEditing(true)} className="font-medium text-brand hover:underline">
            Sửa
          </button>
        </p>
        <p className="mt-1 whitespace-pre-line leading-relaxed">{review.landlordReply}</p>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="mt-3">
      <label htmlFor={`reply-${review.id}`} className="sr-only">
        Phản hồi đánh giá
      </label>
      <textarea
        id={`reply-${review.id}`}
        rows={2}
        value={text}
        maxLength={MAX_REVIEW_LENGTH}
        onChange={(event) => setText(event.target.value)}
        placeholder="Cảm ơn góp ý, hoặc giải thích cách bạn đã khắc phục. Phản hồi hiển thị công khai trên trang phòng."
        className="w-full rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-faint focus:border-ink"
      />
      {error !== null && <p className="mt-1 text-xs text-danger">{error}</p>}
      <div className="mt-2 flex justify-end gap-2">
        {review.landlordReply !== null && (
          <button
            type="button"
            onClick={() => {
              setText(review.landlordReply ?? '');
              setEditing(false);
            }}
            className="rounded-full px-4 py-2 text-sm font-medium hover:bg-surface"
          >
            Hủy
          </button>
        )}
        <button
          type="submit"
          disabled={saving || (text.trim() === '' && review.landlordReply === null)}
          className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
        >
          {saving ? 'Đang lưu…' : text.trim() === '' && review.landlordReply !== null ? 'Xóa phản hồi' : 'Gửi phản hồi'}
        </button>
      </div>
    </form>
  );
}

/** /chu-tro/danh-gia — tenant reviews of the landlord's houses, with public replies. */
export function ReviewList() {
  const [houses, setHouses] = useState<BoardingHouseSummary[]>([]);
  const [houseId, setHouseId] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [items, setItems] = useState<LandlordReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    landlordApi
      .listHouses()
      .then(setHouses)
      .catch(() => setHouses([]));
  }, []);

  const load = useCallback(() => {
    setItems(null);
    setError(null);
    landlordReviewsApi
      .list(houseId ?? undefined)
      .then(setItems)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được đánh giá'));
  }, [houseId]);

  useEffect(() => {
    load();
  }, [load]);

  const all = items ?? [];
  const average = all.length === 0 ? null : all.reduce((sum, review) => sum + review.rating, 0) / all.length;
  const unanswered = all.filter((review) => review.landlordReply === null).length;
  const visible = all.filter((review) =>
    filter === 'unanswered' ? review.landlordReply === null : filter === 'low' ? review.rating <= 3 : true,
  );

  return (
    <>
      <PageHeader
        title="Đánh giá"
        description={
          average !== null
            ? `Trung bình ${average.toFixed(1)} sao từ ${all.length} đánh giá${unanswered > 0 ? `, ${unanswered} chưa phản hồi` : ''}.`
            : 'Người thuê đánh giá sau khi ở ít nhất 7 ngày. Đánh giá và phản hồi của bạn hiển thị trên trang phòng.'
        }
      />

      <div className="px-5 py-6 sm:px-8">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div className="w-64">
            <HouseSelect houses={houses} value={houseId} onChange={setHouseId} allowAll />
          </div>
          <div role="tablist" aria-label="Lọc đánh giá" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                onClick={() => setFilter(item.id)}
                className={`rounded-full px-4 py-2 text-sm ${
                  filter === item.id ? 'bg-white font-semibold shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {error !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        {items === null && error === null && <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

        {items !== null && visible.length === 0 && (
          <div className="flex items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-6 text-sm text-ink-soft">
            <MessageSquareQuote className="mt-0.5 size-5 shrink-0 text-ink-faint" aria-hidden />
            {all.length === 0 ? 'Chưa có đánh giá nào.' : 'Không có đánh giá nào khớp bộ lọc.'}
          </div>
        )}

        {visible.length > 0 && (
          <ul className="max-w-3xl space-y-4">
            {visible.map((review) => (
              <li key={review.id} className="rounded-[var(--radius-card)] border border-line p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars value={review.rating} size="md" />
                    <span className="text-sm font-semibold">{review.tenantFullName}</span>
                  </div>
                  <span className="text-xs text-ink-faint">{dateLabel(review.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs text-ink-soft">
                  {review.boardingHouse.name}, phòng {review.roomCode}
                </p>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{review.comment}</p>
                <ReplyForm
                  review={review}
                  onSaved={(updated) =>
                    setItems((current) => (current ?? []).map((item) => (item.id === updated.id ? updated : item)))
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
