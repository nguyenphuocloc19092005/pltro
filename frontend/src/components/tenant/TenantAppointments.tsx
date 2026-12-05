'use client';

import { CalendarClock, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FormError } from '@/components/auth/form-fields';
import { AppointmentStatusBadge } from '@/components/landlord/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { tenantAppointmentsApi, weekdayVi, type Appointment } from '@/lib/api/appointments';
import { ApiError } from '@/lib/api/client';
import { formatDateVi } from '@/lib/date-vn';
import { IdentityReminder } from '@/components/identity/IdentityReminder';

function isCancellable(appointment: Appointment): boolean {
  const active = appointment.status === 'PENDING' || appointment.status === 'CONFIRMED' || appointment.status === 'RESCHEDULED';
  return active && new Date(appointment.scheduledAt).getTime() > Date.now();
}

function CancelForm({ appointment, onDone }: { appointment: Appointment; onDone: (updated: Appointment) => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      onDone(await tenantAppointmentsApi.cancel(appointment.id, reason.trim() === '' ? undefined : reason.trim()));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Hủy lịch không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />
      <p className="text-sm text-ink-soft">
        Hủy lịch xem phòng {appointment.room.code} lúc {appointment.time}, {formatDateVi(appointment.date)}. Chủ trọ sẽ nhận được thông báo.
      </p>
      <div>
        <label htmlFor="cancel-reason" className="mb-1.5 block text-sm font-medium">
          Lý do <span className="font-normal text-ink-faint">(không bắt buộc)</span>
        </label>
        <textarea
          id="cancel-reason"
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="w-full resize-none rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none hover:border-ink-faint focus:border-ink"
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="h-11 w-full rounded-full bg-danger text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
      >
        {submitting ? 'Đang hủy…' : 'Hủy lịch'}
      </button>
    </form>
  );
}

export function TenantAppointments() {
  const [items, setItems] = useState<Appointment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);

  const load = useCallback(() => {
    tenantAppointmentsApi
      .list()
      .then(setItems)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được lịch xem phòng'));
  }, []);

  useEffect(load, [load]);

  const upcoming = (items ?? [])
    .filter((item) => isCancellable(item))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const history = (items ?? []).filter((item) => !upcoming.includes(item));

  const renderItem = (appointment: Appointment) => (
    <li key={appointment.id} className="rounded-[var(--radius-card)] border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-4">
          <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-surface py-2">
            <span className="text-xs text-ink-soft">{weekdayVi(appointment.date)}</span>
            <span className="tabular text-lg font-semibold leading-tight">{appointment.date.slice(8, 10)}</span>
            <span className="tabular text-xs text-ink-soft">thg {Number(appointment.date.slice(5, 7))}</span>
          </div>
          <div className="min-w-0">
            <p className="font-semibold">
              <span className="tabular">{appointment.time}</span>, phòng{' '}
              <Link href={`/phong/${appointment.room.id}`} className="hover:underline">
                {appointment.room.code}
              </Link>
            </p>
            <p className="text-sm text-ink-soft">{appointment.boardingHouse.name}</p>
            <p className="mt-1 flex items-start gap-1 text-xs text-ink-faint">
              <MapPin className="mt-px size-3.5 shrink-0" aria-hidden />
              {appointment.boardingHouse.address}
            </p>
          </div>
        </div>
        <AppointmentStatusBadge status={appointment.status} />
      </div>

      {(appointment.landlordNote !== null || appointment.cancelledReason !== null || appointment.landlord.phone !== null) && (
        <div className="mt-4 space-y-1 rounded-xl bg-surface px-4 py-3 text-sm">
          {appointment.landlord.phone !== null && appointment.status === 'CONFIRMED' && (
            <p className="flex items-center gap-2">
              <Phone className="size-4 text-ink-soft" aria-hidden />
              Chủ trọ {appointment.landlord.fullName}:{' '}
              <a href={`tel:${appointment.landlord.phone}`} className="font-medium text-brand hover:underline">
                {appointment.landlord.phone}
              </a>
            </p>
          )}
          {appointment.landlordNote !== null && <p>Lời nhắn của chủ trọ: {appointment.landlordNote}</p>}
          {appointment.status === 'CANCELLED' && appointment.cancelledReason !== null && (
            <p className="text-ink-soft">Lý do hủy: {appointment.cancelledReason}</p>
          )}
        </div>
      )}

      {isCancellable(appointment) && (
        <div className="mt-4 flex flex-wrap gap-2">
          <a
            href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(appointment.boardingHouse.address)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-ink"
          >
            Xem bản đồ
          </a>
          <button
            type="button"
            onClick={() => setCancelling(appointment)}
            className="rounded-full px-4 py-2 text-sm font-medium text-danger hover:bg-danger-soft"
          >
            Hủy lịch
          </button>
        </div>
      )}
    </li>
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Lịch xem phòng</h1>
      {items !== null && (
        <p className="mt-1 text-sm text-ink-soft">
          {upcoming.length > 0 ? `Bạn có ${upcoming.length} lịch sắp tới.` : 'Bạn chưa có lịch nào sắp tới.'}
        </p>
      )}

      <IdentityReminder className="mt-6" />
      {error !== null && <p className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {items === null && error === null && <div className="mt-6 h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

      {items !== null && items.length === 0 && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
          <CalendarClock className="size-6 text-ink-faint" aria-hidden />
          <p className="font-medium">Chưa có lịch xem phòng nào</p>
          <p className="text-sm text-ink-soft">Mở một phòng bạn thích và chọn khung giờ để hẹn chủ trọ.</p>
          <Link
            href="/tim-phong"
            className="mt-1 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            Tìm phòng
          </Link>
        </div>
      )}

      {upcoming.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 text-sm font-semibold text-ink-soft">Sắp tới</h2>
          <ul className="space-y-4">{upcoming.map(renderItem)}</ul>
        </section>
      )}

      {history.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold text-ink-soft">Đã qua và đã hủy</h2>
          <ul className="space-y-4 opacity-80">{history.map(renderItem)}</ul>
        </section>
      )}

      <Modal open={cancelling !== null} title="Hủy lịch xem phòng" onClose={() => setCancelling(null)}>
        {cancelling !== null && (
          <CancelForm
            key={cancelling.id}
            appointment={cancelling}
            onDone={(updated) => {
              setCancelling(null);
              setItems((current) => (current ?? []).map((item) => (item.id === updated.id ? updated : item)));
            }}
          />
        )}
      </Modal>
    </div>
  );
}
