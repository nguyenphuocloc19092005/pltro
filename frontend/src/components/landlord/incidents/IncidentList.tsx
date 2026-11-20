'use client';

import { Phone, Wrench } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FormError } from '@/components/auth/form-fields';
import { IncidentPhotos } from '@/components/incidents/IncidentPhotos';
import { Modal } from '@/components/ui/Modal';
import { ApiError } from '@/lib/api/client';
import {
  landlordIncidentsApi,
  timeAgoVi,
  type Incident,
  type IncidentScope,
  type LandlordIncidentAction,
} from '@/lib/api/incidents';
import { landlordApi, type BoardingHouseSummary } from '@/lib/api/properties';
import { onRealtimeNotification } from '@/lib/realtime';
import { HouseSelect } from '../HouseSelect';
import { PageHeader } from '../LandlordShell';
import { IncidentPriorityBadge, IncidentStatusBadge } from '../StatusBadge';

const TABS: Array<{ id: IncidentScope; label: string; empty: string }> = [
  { id: 'active', label: 'Cần xử lý', empty: 'Không có sự cố nào cần xử lý.' },
  { id: 'resolved', label: 'Chờ người thuê xác nhận', empty: 'Không có sự cố nào đang chờ xác nhận.' },
  { id: 'closed', label: 'Đã đóng', empty: 'Chưa có sự cố nào đã đóng.' },
  { id: 'all', label: 'Tất cả', empty: 'Chưa có sự cố nào.' },
];

const ACTION_COPY: Record<LandlordIncidentAction, { title: string; label: string; placeholder: string; done: string }> = {
  IN_PROGRESS: {
    title: 'Nhận xử lý',
    label: 'Lời nhắn cho người thuê (không bắt buộc)',
    placeholder: 'Ví dụ: chiều mai 3h thợ qua sửa, bạn có ở phòng không?',
    done: 'Đã báo người thuê bạn đang xử lý.',
  },
  RESOLVED: {
    title: 'Báo đã xử lý xong',
    label: 'Đã làm gì (không bắt buộc)',
    placeholder: 'Ví dụ: đã thay ron vòi sen mới',
    done: 'Đã báo người thuê kiểm tra lại. Sự cố tự đóng sau 3 ngày nếu họ không phản hồi.',
  },
  REJECTED: {
    title: 'Từ chối sự cố',
    label: 'Lý do',
    placeholder: 'Ví dụ: hư hỏng do người thuê, theo hợp đồng người thuê tự sửa',
    done: 'Đã từ chối và gửi lý do cho người thuê.',
  },
};

function ActionForm({
  incident,
  action,
  onDone,
}: {
  incident: Incident;
  action: LandlordIncidentAction;
  onDone: () => void;
}) {
  const copy = ACTION_COPY[action];
  const [response, setResponse] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (action === 'REJECTED' && response.trim().length < 3) {
      setError('Nhập lý do để người thuê biết vì sao từ chối.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await landlordIncidentsApi.updateStatus(incident.id, action, response.trim() === '' ? undefined : response.trim());
      onDone();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Cập nhật không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />
      <p className="rounded-xl bg-surface px-4 py-3 text-sm">
        <span className="font-semibold">{incident.title}</span>, phòng {incident.room.code}
      </p>
      <div>
        <label htmlFor="incident-response" className="mb-1.5 block text-sm font-medium">
          {copy.label}
        </label>
        <textarea
          id="incident-response"
          rows={3}
          maxLength={1000}
          value={response}
          onChange={(event) => setResponse(event.target.value)}
          placeholder={copy.placeholder}
          className="w-full resize-none rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-ink"
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className={`h-11 w-full rounded-full text-sm font-semibold text-white disabled:opacity-50 ${
          action === 'REJECTED' ? 'bg-danger hover:opacity-90' : 'bg-brand hover:bg-brand-hover'
        }`}
      >
        {submitting ? 'Đang lưu…' : copy.title}
      </button>
    </form>
  );
}

export function IncidentList() {
  const [houses, setHouses] = useState<BoardingHouseSummary[]>([]);
  const [houseId, setHouseId] = useState<number | null>(null);
  const [tab, setTab] = useState<IncidentScope>('active');
  const [items, setItems] = useState<Incident[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ incident: Incident; action: LandlordIncidentAction } | null>(null);

  useEffect(() => {
    landlordApi.listHouses().then(setHouses).catch(() => setHouses([]));
  }, []);

  const load = useCallback(() => {
    setError(null);
    landlordIncidentsApi
      .list({ scope: tab, boardingHouseId: houseId ?? undefined })
      .then(setItems)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được sự cố'));
  }, [tab, houseId]);

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  useEffect(
    () =>
      onRealtimeNotification((notification) => {
        if (notification.refType === 'INCIDENT') load();
      }),
    [load],
  );

  const activeTab = TABS.find((item) => item.id === tab) ?? TABS[0];
  const urgentCount = (items ?? []).filter((item) => item.priority === 'URGENT' && item.status === 'OPEN').length;

  return (
    <>
      <PageHeader
        title="Sự cố"
        description={
          tab === 'active' && urgentCount > 0
            ? `${urgentCount} sự cố khẩn cấp chưa được nhận xử lý.`
            : 'Người thuê báo hỏng hóc kèm ảnh. Sự cố khẩn cấp luôn nằm đầu danh sách.'
        }
      />

      <div className="px-5 py-6 sm:px-8">
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div className="w-64">
            <HouseSelect houses={houses} value={houseId} onChange={setHouseId} allowAll />
          </div>
          <div role="tablist" aria-label="Lọc sự cố" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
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
            <Wrench className="size-6 text-ink-faint" aria-hidden />
            <p className="font-medium">{activeTab.empty}</p>
          </div>
        )}

        {items !== null && items.length > 0 && (
          <ul className="space-y-3">
            {items.map((incident) => (
              <li
                key={incident.id}
                className={`rounded-[var(--radius-card)] border p-5 ${
                  incident.priority === 'URGENT' && incident.status === 'OPEN' ? 'border-danger/40' : 'border-line'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{incident.title}</span>
                      <IncidentPriorityBadge priority={incident.priority} />
                      <IncidentStatusBadge status={incident.status} />
                    </div>
                    <p className="mt-0.5 text-sm text-ink-soft">
                      Phòng {incident.room.code}, {incident.boardingHouse.name}, báo {timeAgoVi(incident.createdAt)}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <p>{incident.reporter.fullName}</p>
                    {incident.reporter.phone !== null && (
                      <a
                        href={`tel:${incident.reporter.phone}`}
                        className="inline-flex items-center gap-1 text-brand hover:underline"
                      >
                        <Phone className="size-3.5" aria-hidden />
                        {incident.reporter.phone}
                      </a>
                    )}
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-line text-sm">{incident.description}</p>
                {incident.imageCount > 0 && (
                  <div className="mt-3">
                    <IncidentPhotos incidentId={incident.id} count={incident.imageCount} />
                  </div>
                )}
                {incident.landlordResponse !== null && (
                  <p className="mt-3 text-sm text-ink-soft">Phản hồi của bạn: {incident.landlordResponse}</p>
                )}

                {(incident.status === 'OPEN' || incident.status === 'IN_PROGRESS') && (
                  <div className="mt-4 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDialog({ incident, action: 'REJECTED' })}
                      className="rounded-full px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-surface hover:text-danger"
                    >
                      Từ chối
                    </button>
                    {incident.status === 'OPEN' && (
                      <button
                        type="button"
                        onClick={() => setDialog({ incident, action: 'IN_PROGRESS' })}
                        className="rounded-full border border-line px-4 py-1.5 text-sm font-medium hover:border-ink"
                      >
                        Nhận xử lý
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDialog({ incident, action: 'RESOLVED' })}
                      className="rounded-full bg-brand px-4 py-1.5 text-sm font-semibold text-white hover:bg-brand-hover"
                    >
                      Đã xử lý xong
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={dialog !== null}
        title={dialog !== null ? ACTION_COPY[dialog.action].title : ''}
        onClose={() => setDialog(null)}
      >
        {dialog !== null && (
          <ActionForm
            key={`${dialog.incident.id}-${dialog.action}`}
            incident={dialog.incident}
            action={dialog.action}
            onDone={() => {
              setNotice(ACTION_COPY[dialog.action].done);
              setDialog(null);
              load();
            }}
          />
        )}
      </Modal>
    </>
  );
}
