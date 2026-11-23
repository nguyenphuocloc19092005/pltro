'use client';

import { CalendarCheck } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { FormError } from '@/components/auth/form-fields';
import { ApiError } from '@/lib/api/client';
import {
  getViewingSlots,
  suggestedTimesOf,
  tenantAppointmentsApi,
  weekdayShortVi,
  weekdayVi,
  type Appointment,
  type ViewingSlots,
} from '@/lib/api/appointments';
import { useAuth } from '@/lib/auth/AuthProvider';
import { addDays, formatDateVi, todayVN } from '@/lib/date-vn';

interface BookingPanelProps {
  roomId: number;
  roomCode: string;
  isAvailable: boolean;
}

const BOOKABLE_DAYS = 14;

const PERIODS: Array<{ label: string; from: string; to: string }> = [
  { label: 'Sáng', from: '00:00', to: '11:59' },
  { label: 'Chiều', from: '12:00', to: '17:59' },
  { label: 'Tối', from: '18:00', to: '23:59' },
];

export function BookingPanel({ roomId, roomCode, isAvailable }: BookingPanelProps) {
  const { user, status } = useAuth();
  const days = useMemo(() => {
    const today = todayVN();
    return Array.from({ length: BOOKABLE_DAYS }, (_, index) => addDays(today, index));
  }, []);

  const [date, setDate] = useState(days[0]);
  const [slots, setSlots] = useState<ViewingSlots | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [booked, setBooked] = useState<Appointment | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reloadSlots = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    if (!isAvailable) {
      return;
    }
    const controller = new AbortController();
    setSlots(null);
    setSlotsError(null);
    getViewingSlots(roomId, date, controller.signal)
      .then(setSlots)
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setSlotsError(caught instanceof ApiError ? caught.message : 'Không tải được khung giờ');
        }
      });
    return () => controller.abort();
  }, [roomId, date, isAvailable, reloadKey]);

  const nextPath = `/phong/${roomId}`;
  const isTenant = user?.role === 'TENANT';
  const freeCount = slots?.slots.filter((slot) => slot.available).length ?? 0;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (time === null) {
      setError('Chọn một khung giờ trước khi đặt lịch.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const appointment = await tenantAppointmentsApi.create({
        roomId,
        date,
        time,
        note: note.trim() === '' ? undefined : note.trim(),
      });
      setBooked(appointment);
    } catch (caught) {
      const suggestions = suggestedTimesOf(caught);
      const message = caught instanceof ApiError ? caught.message : 'Đặt lịch không thành công';
      setError(suggestions.length > 0 ? `${message} Còn trống: ${suggestions.join(', ')}.` : message);
      setTime(null);
      reloadSlots();
    } finally {
      setSubmitting(false);
    }
  };

  if (booked !== null) {
    return (
      <div className="rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft p-5">
        <CalendarCheck className="size-6 text-brand" aria-hidden />
        <p className="mt-3 font-semibold">Đã gửi yêu cầu xem phòng {roomCode}</p>
        <p className="mt-1 text-sm text-ink-soft">
          {booked.time}, {weekdayVi(booked.date)} {formatDateVi(booked.date)}. Chủ trọ sẽ xác nhận và bạn nhận được thông báo
          ngay trên chuông.
        </p>
        <Link
          href="/toi/lich-xem"
          className="mt-4 inline-flex h-10 items-center rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Xem lịch của tôi
        </Link>
      </div>
    );
  }

  if (!isAvailable) {
    return (
      <div className="rounded-[var(--radius-card)] border border-line p-5">
        <p className="font-semibold">Phòng đã có người thuê</p>
        <p className="mt-1 text-sm text-ink-soft">Bạn xem các phòng còn trống khác của dãy trọ ở bên dưới.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="min-w-0 rounded-[var(--radius-card)] border border-line p-5">
      <h2 className="font-semibold">Hẹn xem phòng</h2>
      <p className="mt-0.5 text-sm text-ink-soft">Mỗi lượt 30 phút, chủ trọ xác nhận trước giờ hẹn.</p>

      {/* min-w-0: a fieldset defaults to min-width: min-content and would stretch to fit all 14 days. */}
      <fieldset className="mt-4 min-w-0">
        <legend className="sr-only">Chọn ngày</legend>
        <div className="-mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 pb-2">
          {days.map((day, index) => {
            const selected = day === date;
            return (
              <button
                key={day}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setDate(day);
                  setTime(null);
                  setError(null);
                }}
                className={`flex w-14 shrink-0 snap-start flex-col items-center rounded-xl border py-2 text-sm transition-colors ${
                  selected ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink-faint'
                }`}
              >
                <span className={`text-xs ${selected ? 'text-white/70' : 'text-ink-soft'}`}>
                  {index === 0 ? 'Hôm nay' : weekdayShortVi(day)}
                </span>
                <span className="tabular font-semibold">{day.slice(8, 10)}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="mt-3 min-w-0">
        <legend className="mb-2 text-sm font-medium">
          Giờ trống {weekdayVi(date).toLowerCase()} {formatDateVi(date)}
        </legend>
        {slotsError !== null && <p className="text-sm text-danger">{slotsError}</p>}
        {slots === null && slotsError === null && <div className="h-28 animate-pulse rounded-xl bg-surface" />}
        {slots !== null && freeCount === 0 && (
          <p className="rounded-xl bg-surface px-4 py-3 text-sm text-ink-soft">Ngày này đã kín lịch, bạn chọn ngày khác nhé.</p>
        )}
        {slots !== null && freeCount > 0 && (
          <div className="space-y-3">
            {PERIODS.map((period) => {
              const periodSlots = slots.slots.filter((slot) => slot.time >= period.from && slot.time <= period.to);
              if (!periodSlots.some((slot) => slot.available)) {
                return null;
              }
              return (
                <div key={period.label}>
                  <p className="mb-1.5 text-xs text-ink-faint">{period.label}</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {periodSlots.map((slot) => {
                      const selected = slot.time === time;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={!slot.available}
                          aria-pressed={selected}
                          onClick={() => {
                            setTime(slot.time);
                            setError(null);
                          }}
                          className={`tabular h-9 rounded-lg border text-sm transition-colors disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface disabled:text-ink-faint disabled:line-through ${
                            selected ? 'border-brand bg-brand font-semibold text-white' : 'border-line hover:border-ink'
                          }`}
                        >
                          {slot.time}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </fieldset>

      {isTenant && (
        <div className="mt-4">
          <label htmlFor="viewing-note" className="mb-1.5 block text-sm font-medium">
            Lời nhắn cho chủ trọ <span className="font-normal text-ink-faint">(không bắt buộc)</span>
          </label>
          <textarea
            id="viewing-note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Ví dụ: mình đi 2 người, có xe máy"
            className="w-full resize-none rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-ink"
          />
        </div>
      )}

      <div className="mt-4 space-y-3">
        <FormError message={error} />
        {status === 'loading' && <div className="h-11 animate-pulse rounded-full bg-surface" />}
        {status === 'guest' && (
          <Link
            href={`/dang-nhap?next=${encodeURIComponent(nextPath)}`}
            className="flex h-11 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Đăng nhập để đặt lịch
          </Link>
        )}
        {status === 'authenticated' && !isTenant && (
          <p className="rounded-xl bg-surface px-4 py-3 text-sm text-ink-soft">
            Tài khoản chủ trọ không đặt lịch xem phòng được. Hãy dùng tài khoản người thuê.
          </p>
        )}
        {isTenant && (
          <button
            type="submit"
            disabled={submitting || time === null}
            className="h-11 w-full rounded-full bg-brand text-sm font-semibold text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Đang gửi…' : time === null ? 'Chọn giờ để đặt lịch' : `Đặt lịch ${time}, ${formatDateVi(date)}`}
          </button>
        )}
      </div>
    </form>
  );
}
