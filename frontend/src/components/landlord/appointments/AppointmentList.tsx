'use client';

import { CalendarClock, Check, MessageSquareText, Phone, UserX } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FormError } from '@/components/auth/form-fields';
import { Modal } from '@/components/ui/Modal';
import {
  landlordAppointmentsApi,
  weekdayVi,
  type Appointment,
  type AppointmentScope,
} from '@/lib/api/appointments';
import { ApiError } from '@/lib/api/client';
import { landlordApi, type BoardingHouseSummary } from '@/lib/api/properties';
import { addDays, formatDateVi, todayVN } from '@/lib/date-vn';
import { onRealtimeNotification } from '@/lib/realtime';
import { HouseSelect } from '../HouseSelect';
import { PageHeader } from '../LandlordShell';
import { AppointmentStatusBadge } from '../StatusBadge';

const TABS: Array<{ id: AppointmentScope; label: string; empty: string }> = [
  { id: 'upcoming', label: 'Sắp tới', empty: 'Chưa có lịch xem phòng nào sắp tới.' },
  { id: 'pending', label: 'Chờ xác nhận', empty: 'Không có yêu cầu nào đang chờ bạn xác nhận.' },
  { id: 'past', label: 'Đã qua', empty: 'Chưa có lịch nào đã qua.' },
  { id: 'all', label: 'Tất cả', empty: 'Chưa có lịch xem phòng nào.' },
];

type Dialog = { kind: 'confirm' | 'reject'; appointment: Appointment } | null;

function dayHeading(date: string): string {
  const today = todayVN();
  if (date === today) return `Hôm nay, ${formatDateVi(date)}`;
  if (date === addDays(today, 1)) return `Ngày mai, ${formatDateVi(date)}`;
  if (date === addDays(today, -1)) return `Hôm qua, ${formatDateVi(date)}`;
  return `${weekdayVi(date)}, ${formatDateVi(date)}`;
}

function groupByDate(items: Appointment[]): Array<{ date: string; items: Appointment[] }> {
  const groups: Array<{ date: string; items: Appointment[] }> = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.date === item.date) {
      last.items.push(item);
    } else {
      groups.push({ date: item.date, items: [item] });
    }
  }
  return groups;
}

function ConfirmForm({ appointment, onDone }: { appointment: Appointment; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await landlordAppointmentsApi.confirm(appointment.id, note.trim() === '' ? undefined : note.trim());
      onDone();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Xác nhận không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />
      <p className="rounded-xl bg-surface px-4 py-3 text-sm">
        {appointment.tenant.fullName} xem phòng <span className="font-semibold">{appointment.room.code}</span> lúc{' '}
        <span className="font-semibold">{appointment.time}</span>, {weekdayVi(appointment.date).toLowerCase()} {formatDateVi(appointment.date)}.
        Người thuê sẽ thấy số điện thoại của bạn sau khi xác nhận.
      </p>
      <div>
        <label htmlFor="confirm-note" className="mb-1.5 block text-sm font-medium">
          Lời nhắn <span className="font-normal text-ink-faint">(không bắt buộc)</span>
        </label>
        <textarea
          id="confirm-note"
          rows={2}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ví dụ: tới cổng gọi mình ra mở, để xe trong sân"
          className="w-full resize-none rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-ink"
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="h-11 w-full rounded-full bg-brand text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
      >
        {submitting ? 'Đang xác nhận…' : 'Xác nhận lịch'}
      </button>
    </form>
  );
}

const REJECT_PRESETS = ['Trùng lịch cá nhân', 'Phòng vừa có người cọc', 'Khung giờ này không tiện, bạn chọn giờ khác'];

function RejectForm({ appointment, onDone }: { appointment: Appointment; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isConfirmed = appointment.status === 'CONFIRMED';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setError('Nhập lý do để người thuê biết (ít nhất 3 ký tự).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await landlordAppointmentsApi.reject(appointment.id, reason.trim());
      onDone();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Thao tác không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />
      <p className="text-sm text-ink-soft">
        {isConfirmed ? 'Hủy' : 'Từ chối'} lịch của {appointment.tenant.fullName} lúc {appointment.time}, {formatDateVi(appointment.date)}.
      </p>
      <div className="flex flex-wrap gap-1.5">
        {REJECT_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setReason(preset)}
            className="rounded-full border border-line px-3 py-1 text-xs hover:border-ink"
          >
            {preset}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="reject-reason" className="mb-1.5 block text-sm font-medium">
          Lý do
        </label>
        <textarea
          id="reject-reason"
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
        {submitting ? 'Đang gửi…' : isConfirmed ? 'Hủy lịch' : 'Từ chối lịch'}
      </button>
    </form>
  );
}

export function AppointmentList() {
  const [houses, setHouses] = useState<BoardingHouseSummary[]>([]);
  const [houseId, setHouseId] = useState<number | null>(null);
  const [tab, setTab] = useState<AppointmentScope>('upcoming');
  const [items, setItems] = useState<Appointment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    landlordApi.listHouses().then(setHouses).catch(() => setHouses([]));
  }, []);

  const load = useCallback(() => {
    setError(null);
    landlordAppointmentsApi
      .list({ scope: tab, boardingHouseId: houseId ?? undefined })
      .then(setItems)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được lịch xem phòng'));
  }, [tab, houseId]);

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  // A tenant booked or cancelled: refresh in place.
  useEffect(
    () =>
      onRealtimeNotification((notification) => {
        if (notification.refType === 'APPOINTMENT') load();
      }),
    [load],
  );

  const markOutcome = async (appointment: Appointment, outcome: 'complete' | 'noShow'): Promise<void> => {
    setBusyId(appointment.id);
    setNotice(null);
    try {
      await (outcome === 'complete'
        ? landlordAppointmentsApi.complete(appointment.id)
        : landlordAppointmentsApi.noShow(appointment.id));
      load();
    } catch (caught) {
      setNotice(caught instanceof ApiError ? caught.message : 'Thao tác không thành công');
    } finally {
      setBusyId(null);
    }
  };

  const closeDialog = (message: string): void => {
    setDialog(null);
    setNotice(message);
    load();
  };

  const pendingCount = (items ?? []).filter((item) => item.status === 'PENDING').length;
  const activeTab = TABS.find((item) => item.id === tab) ?? TABS[0];
  const now = Date.now();

  return (
    <>
      <PageHeader
        title="Lịch xem phòng"
        description={
          tab === 'upcoming' && pendingCount > 0
            ? `${pendingCount} yêu cầu đang chờ bạn xác nhận. Yêu cầu chưa xác nhận sẽ tự hủy khi qua giờ hẹn.`
            : 'Người thuê đặt lịch từ trang phòng hoặc qua chatbot.'
        }
      />

      <div className="px-5 py-6 sm:px-8">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div className="w-64">
            <HouseSelect houses={houses} value={houseId} onChange={setHouseId} allowAll />
          </div>
          <div role="tablist" aria-label="Lọc lịch xem phòng" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  tab === item.id ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {notice !== null && <p className="mb-4 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">{notice}</p>}
        {error !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        {items === null && error === null && <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

        {items !== null && items.length === 0 && (
          <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
            <CalendarClock className="size-6 text-ink-faint" aria-hidden />
            <p className="font-medium">{activeTab.empty}</p>
            <p className="text-sm text-ink-soft">Dãy trọ cần ở trạng thái Đang hiển thị để người thuê tìm thấy và đặt lịch.</p>
          </div>
        )}

        {items !== null && items.length > 0 && (
          <div className="space-y-8">
            {groupByDate(items).map((group) => (
              <section key={group.date}>
                <h2 className="mb-2 text-sm font-semibold text-ink-soft">{dayHeading(group.date)}</h2>
                <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
                  {group.items.map((appointment) => {
                    const started = new Date(appointment.scheduledAt).getTime() <= now;
                    const canAnswer = !started && (appointment.status === 'PENDING' || appointment.status === 'RESCHEDULED');
                    const canCancel = !started && appointment.status === 'CONFIRMED';
                    const canMark = started && appointment.status === 'CONFIRMED';
                    return (
                      <li key={appointment.id} className="flex flex-wrap items-start gap-4 px-4 py-4 sm:flex-nowrap">
                        <span className="tabular w-14 shrink-0 pt-0.5 text-lg font-semibold">{appointment.time}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{appointment.tenant.fullName}</span>
                            <AppointmentStatusBadge status={appointment.status} />
                            {appointment.source === 'CHATBOT' && (
                              <span className="text-xs text-ink-faint">qua chatbot</span>
                            )}
                          </div>
                          <p className="mt-0.5 text-sm text-ink-soft">
                            Phòng {appointment.room.code}, {appointment.boardingHouse.name}
                          </p>
                          {appointment.tenant.phone !== null && (
                            <a
                              href={`tel:${appointment.tenant.phone}`}
                              className="mt-1 inline-flex items-center gap-1.5 text-sm text-brand hover:underline"
                            >
                              <Phone className="size-3.5" aria-hidden />
                              {appointment.tenant.phone}
                            </a>
                          )}
                          {appointment.tenantNote !== null && (
                            <p className="mt-2 flex items-start gap-1.5 text-sm">
                              <MessageSquareText className="mt-0.5 size-4 shrink-0 text-ink-faint" aria-hidden />
                              {appointment.tenantNote}
                            </p>
                          )}
                          {appointment.status === 'CANCELLED' && appointment.cancelledReason !== null && (
                            <p className="mt-1 text-xs text-ink-faint">Lý do hủy: {appointment.cancelledReason}</p>
                          )}
                        </div>
                        <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
                          {canAnswer && (
                            <>
                              <button
                                type="button"
                                onClick={() => setDialog({ kind: 'reject', appointment })}
                                className="rounded-full px-3 py-1.5 text-sm font-medium text-danger hover:bg-danger-soft"
                              >
                                Từ chối
                              </button>
                              <button
                                type="button"
                                onClick={() => setDialog({ kind: 'confirm', appointment })}
                                className="flex items-center gap-1.5 rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-hover"
                              >
                                <Check className="size-4" aria-hidden />
                                Xác nhận
                              </button>
                            </>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => setDialog({ kind: 'reject', appointment })}
                              className="rounded-full px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-surface hover:text-danger"
                            >
                              Hủy lịch
                            </button>
                          )}
                          {canMark && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === appointment.id}
                                onClick={() => void markOutcome(appointment, 'noShow')}
                                className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:border-ink disabled:opacity-50"
                              >
                                <UserX className="size-4" aria-hidden />
                                Không đến
                              </button>
                              <button
                                type="button"
                                disabled={busyId === appointment.id}
                                onClick={() => void markOutcome(appointment, 'complete')}
                                className="flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                              >
                                <Check className="size-4" aria-hidden />
                                Đã xem
                              </button>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={dialog !== null}
        title={
          dialog?.kind === 'confirm'
            ? 'Xác nhận lịch xem phòng'
            : dialog?.appointment.status === 'CONFIRMED'
              ? 'Hủy lịch xem phòng'
              : 'Từ chối lịch xem phòng'
        }
        onClose={() => setDialog(null)}
      >
        {dialog?.kind === 'confirm' && (
          <ConfirmForm
            key={dialog.appointment.id}
            appointment={dialog.appointment}
            onDone={() => closeDialog('Đã xác nhận và báo cho người thuê.')}
          />
        )}
        {dialog?.kind === 'reject' && (
          <RejectForm
            key={dialog.appointment.id}
            appointment={dialog.appointment}
            onDone={() => closeDialog('Đã hủy lịch và báo lý do cho người thuê.')}
          />
        )}
      </Modal>
    </>
  );
}
