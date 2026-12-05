'use client';

import { Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FormError } from '@/components/auth/form-fields';
import { StarInput, Stars } from '@/components/reviews/Stars';
import { Modal } from '@/components/ui/Modal';
import { ApiError } from '@/lib/api/client';
import type { Contract } from '@/lib/api/contracts';
import {
  MAX_REVIEW_LENGTH,
  MIN_REVIEW_LENGTH,
  MIN_STAY_DAYS_TO_REVIEW,
  RATING_LABEL,
  tenantReviewsApi,
  type TenantReview,
} from '@/lib/api/reviews';
import { addDays, formatDateVi } from '@/lib/date-vn';

interface ContractReviewProps {
  contract: Contract;
  review: TenantReview | null;
  today: string;
  onChange: (contractId: number, review: TenantReview | null) => void;
}

/** Review block at the bottom of a tenant contract card. */
export function ContractReview({ contract, review, today, onChange }: ContractReviewProps) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [comment, setComment] = useState(review?.comment ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (contract.status === 'DRAFT') {
    return null;
  }
  const ended = contract.status === 'EXPIRED' || contract.status === 'TERMINATED';
  const reviewableFrom = addDays(contract.startDate, MIN_STAY_DAYS_TO_REVIEW);
  const canReview = ended || reviewableFrom <= today;

  const openForm = (): void => {
    setRating(review?.rating ?? 0);
    setComment(review?.comment ?? '');
    setError(null);
    setOpen(true);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const text = comment.trim();
    if (rating === 0) {
      setError('Chọn số sao');
      return;
    }
    if (text.length < MIN_REVIEW_LENGTH) {
      setError(`Nhận xét cần ít nhất ${MIN_REVIEW_LENGTH} ký tự`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await tenantReviewsApi.upsert({ contractId: contract.id, rating, comment: text });
      onChange(contract.id, saved);
      setOpen(false);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Gửi đánh giá không thành công');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (): Promise<void> => {
    if (review === null || !window.confirm('Xóa đánh giá này?')) return;
    try {
      await tenantReviewsApi.remove(review.id);
      onChange(contract.id, null);
    } catch {
      window.alert('Xóa không thành công, thử lại');
    }
  };

  return (
    <div className="border-t border-line px-5 py-4">
      {review !== null ? (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold">
              Đánh giá của bạn <Stars value={review.rating} />
            </p>
            <div className="flex gap-1">
              <button type="button" onClick={openForm} className="rounded-full px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand-soft">
                Sửa
              </button>
              <button type="button" onClick={() => void remove()} className="rounded-full px-3 py-1.5 text-sm text-ink-soft hover:bg-surface">
                Xóa
              </button>
            </div>
          </div>
          <p className="mt-1 whitespace-pre-line text-sm text-ink-soft">{review.comment}</p>
          {review.landlordReply !== null && (
            <div className="mt-2 rounded-xl bg-surface px-4 py-3 text-sm">
              <p className="text-xs font-semibold text-ink-soft">Chủ trọ phản hồi</p>
              <p className="mt-1 whitespace-pre-line">{review.landlordReply}</p>
            </div>
          )}
        </div>
      ) : canReview ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">Chia sẻ trải nghiệm ở {contract.houseName} để người thuê sau tham khảo.</p>
          <button
            type="button"
            onClick={openForm}
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-ink"
          >
            <Star className="size-4" aria-hidden />
            Đánh giá
          </button>
        </div>
      ) : (
        <p className="text-sm text-ink-faint">Bạn có thể đánh giá phòng từ ngày {formatDateVi(reviewableFrom)}.</p>
      )}

      <Modal open={open} title={`Đánh giá ${contract.houseName}`} onClose={() => setOpen(false)}>
        <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
          <FormError message={error} />
          <StarInput value={rating} onChange={setRating} labels={RATING_LABEL} />
          <div>
            <label htmlFor={`review-${contract.id}`} className="mb-1.5 block text-sm font-medium">
              Nhận xét
            </label>
            <textarea
              id={`review-${contract.id}`}
              rows={5}
              value={comment}
              maxLength={MAX_REVIEW_LENGTH}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Phòng, an ninh, giờ giấc, chủ trọ hỗ trợ thế nào…"
              className="w-full rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-faint focus:border-ink"
            />
            <p className="mt-1 text-right text-xs text-ink-faint">
              {comment.trim().length}/{MAX_REVIEW_LENGTH}
            </p>
          </div>
          <p className="text-xs text-ink-faint">Tên bạn hiển thị rút gọn, ví dụ “Lộc N.”. Chủ trọ có thể phản hồi công khai.</p>
          <div className="flex justify-end gap-3 border-t border-line pt-4">
            <button type="button" onClick={() => setOpen(false)} className="h-11 rounded-full px-5 text-sm font-medium hover:bg-surface">
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
            >
              {saving ? 'Đang gửi…' : review !== null ? 'Lưu đánh giá' : 'Gửi đánh giá'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
