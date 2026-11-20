'use client';

import { ImagePlus, Plus, Wrench, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { FormError, TextField } from '@/components/auth/form-fields';
import { IncidentPhotos } from '@/components/incidents/IncidentPhotos';
import { IncidentPriorityBadge, IncidentStatusBadge } from '@/components/landlord/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { ApiError } from '@/lib/api/client';
import {
  INCIDENT_PRIORITY_HINT,
  INCIDENT_PRIORITY_LABEL,
  MAX_INCIDENT_IMAGES,
  tenantIncidentsApi,
  timeAgoVi,
  validateImages,
  type Incident,
  type IncidentPriority,
  type TenantContractOption,
} from '@/lib/api/incidents';
import { onRealtimeNotification } from '@/lib/realtime';

const PRIORITIES: IncidentPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

interface Preview {
  file: File;
  url: string;
}

function ReportForm({ contracts, onDone }: { contracts: TenantContractOption[]; onDone: (created: Incident) => void }) {
  const [contractId, setContractId] = useState<number>(contracts[0].id);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<IncidentPriority>('MEDIUM');
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Revoke preview URLs when the form closes (the ref always holds the latest list).
  const previewsRef = useRef<Preview[]>([]);
  previewsRef.current = previews;
  useEffect(() => () => previewsRef.current.forEach((preview) => URL.revokeObjectURL(preview.url)), []);

  const addFiles = (event: ChangeEvent<HTMLInputElement>): void => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = '';
    const next = [...previews.map((preview) => preview.file), ...picked];
    const problem = validateImages(next);
    if (problem !== null) {
      setError(problem);
      return;
    }
    setError(null);
    setPreviews((current) => [...current, ...picked.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };

  const removeFile = (index: number): void => {
    const removed = previews[index];
    if (removed !== undefined) URL.revokeObjectURL(removed.url);
    setPreviews((current) => current.filter((_, position) => position !== index));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (title.trim().length < 5) {
      setError('Tiêu đề cần ít nhất 5 ký tự, ví dụ "Vòi sen bị rò nước".');
      return;
    }
    if (description.trim().length < 10) {
      setError('Mô tả cần ít nhất 10 ký tự: hỏng ở đâu, từ khi nào.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await tenantIncidentsApi.create({
        contractId,
        title: title.trim(),
        description: description.trim(),
        priority,
        images: previews.map((preview) => preview.file),
      });
      onDone(created);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Gửi báo cáo không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />

      {contracts.length > 1 && (
        <div>
          <label htmlFor="incident-room" className="mb-1.5 block text-sm font-medium">
            Phòng
          </label>
          <select
            id="incident-room"
            value={contractId}
            onChange={(event) => setContractId(Number(event.target.value))}
            className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none hover:border-ink-faint focus:border-ink"
          >
            {contracts.map((contract) => (
              <option key={contract.id} value={contract.id}>
                Phòng {contract.roomCode}, {contract.houseName}
              </option>
            ))}
          </select>
        </div>
      )}

      <TextField
        label="Tiêu đề"
        value={title}
        maxLength={150}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Ví dụ: Máy lạnh không mát"
      />

      <div>
        <label htmlFor="incident-description" className="mb-1.5 block text-sm font-medium">
          Mô tả
        </label>
        <textarea
          id="incident-description"
          rows={4}
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Hỏng ở đâu, từ khi nào, khi nào bạn có ở phòng để thợ đến sửa"
          className="w-full resize-none rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-ink"
        />
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Mức độ</legend>
        <div className="grid grid-cols-2 gap-2">
          {PRIORITIES.map((value) => {
            const selected = priority === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => setPriority(value)}
                className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                  selected
                    ? value === 'URGENT'
                      ? 'border-danger bg-danger-soft'
                      : 'border-ink bg-surface'
                    : 'border-line hover:border-ink-faint'
                }`}
              >
                <span className={`block text-sm font-medium ${value === 'URGENT' ? 'text-danger' : ''}`}>
                  {INCIDENT_PRIORITY_LABEL[value]}
                </span>
                <span className="block text-xs text-ink-soft">{INCIDENT_PRIORITY_HINT[value]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div>
        <p className="mb-2 text-sm font-medium">
          Ảnh <span className="font-normal text-ink-faint">(tối đa {MAX_INCIDENT_IMAGES} ảnh, mỗi ảnh dưới 5 MB)</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {previews.map((preview, index) => (
            <div key={preview.url} className="relative size-20 overflow-hidden rounded-lg ring-1 ring-line">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
              <img src={preview.url} alt={`Ảnh ${index + 1}`} className="size-full object-cover" />
              <button
                type="button"
                onClick={() => removeFile(index)}
                className="absolute right-1 top-1 rounded-full bg-ink/70 p-0.5 text-white hover:bg-ink"
                aria-label={`Bỏ ảnh ${index + 1}`}
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
          {previews.length < MAX_INCIDENT_IMAGES && (
            <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-ink-faint text-xs text-ink-soft hover:border-ink hover:text-ink focus-within:ring-2 focus-within:ring-brand">
              <ImagePlus className="size-5" aria-hidden />
              Thêm ảnh
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={addFiles}
                className="sr-only"
              />
            </label>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="h-11 w-full rounded-full bg-brand text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
      >
        {submitting ? 'Đang gửi…' : 'Gửi cho chủ trọ'}
      </button>
    </form>
  );
}

function ReviewForm({ incident, onDone }: { incident: Incident; onDone: (updated: Incident) => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (action: 'CONFIRM' | 'REOPEN'): Promise<void> => {
    if (action === 'REOPEN' && note.trim().length < 3) {
      setError('Cho chủ trọ biết còn hỏng chỗ nào.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      onDone(await tenantIncidentsApi.review(incident.id, action, note.trim() === '' ? undefined : note.trim()));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Gửi không thành công');
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <FormError message={error} />
      <p className="text-sm text-ink-soft">
        Chủ trọ báo đã xử lý xong &quot;{incident.title}&quot;. Bạn kiểm tra lại giúp nhé.
      </p>
      <div>
        <label htmlFor="review-note" className="mb-1.5 block text-sm font-medium">
          Ghi chú <span className="font-normal text-ink-faint">(bắt buộc nếu vẫn chưa ổn)</span>
        </label>
        <textarea
          id="review-note"
          rows={2}
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="w-full resize-none rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none hover:border-ink-faint focus:border-ink"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void submit('REOPEN')}
          className="h-11 rounded-full border border-line text-sm font-semibold hover:border-ink disabled:opacity-50"
        >
          Vẫn chưa ổn
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => void submit('CONFIRM')}
          className="h-11 rounded-full bg-brand text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
        >
          Đã ổn
        </button>
      </div>
    </div>
  );
}

export function TenantIncidents() {
  const [items, setItems] = useState<Incident[] | null>(null);
  const [contracts, setContracts] = useState<TenantContractOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reviewing, setReviewing] = useState<Incident | null>(null);

  const load = useCallback(() => {
    tenantIncidentsApi
      .list()
      .then(setItems)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được sự cố'));
  }, []);

  useEffect(() => {
    load();
    tenantIncidentsApi
      .contracts()
      .then((list) => setContracts(list.filter((contract) => contract.status === 'ACTIVE')))
      .catch(() => setContracts([]));
  }, [load]);

  useEffect(
    () =>
      onRealtimeNotification((notification) => {
        if (notification.refType === 'INCIDENT') load();
      }),
    [load],
  );

  const replace = (updated: Incident): void => {
    setItems((current) => (current ?? []).map((item) => (item.id === updated.id ? updated : item)));
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sự cố</h1>
          <p className="mt-1 text-sm text-ink-soft">Báo hỏng hóc trong phòng, chủ trọ nhận được thông báo ngay.</p>
        </div>
        {contracts.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setReporting(true);
            }}
            className="flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            <Plus className="size-4" aria-hidden />
            Báo sự cố
          </button>
        )}
      </div>

      {notice !== null && <p className="mt-6 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">{notice}</p>}
      {error !== null && <p className="mt-6 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      {items === null && error === null && <div className="mt-6 h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

      {items !== null && items.length === 0 && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
          <Wrench className="size-6 text-ink-faint" aria-hidden />
          <p className="font-medium">Chưa có sự cố nào</p>
          <p className="text-sm text-ink-soft">
            {contracts.length > 0
              ? 'Khi có gì hỏng trong phòng, bấm "Báo sự cố" và chụp ảnh gửi chủ trọ.'
              : 'Bạn cần có hợp đồng thuê đang hiệu lực để báo sự cố.'}
          </p>
        </div>
      )}

      <ul className="mt-6 space-y-4">
        {(items ?? []).map((incident) => (
          <li key={incident.id} className="rounded-[var(--radius-card)] border border-line p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{incident.title}</p>
                <p className="text-sm text-ink-soft">
                  Phòng {incident.room.code}, {incident.boardingHouse.name}, {timeAgoVi(incident.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <IncidentPriorityBadge priority={incident.priority} />
                <IncidentStatusBadge status={incident.status} />
              </div>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm">{incident.description}</p>
            {incident.imageCount > 0 && (
              <div className="mt-3">
                <IncidentPhotos incidentId={incident.id} count={incident.imageCount} />
              </div>
            )}
            {incident.landlordResponse !== null && (
              <p className="mt-4 rounded-xl bg-surface px-4 py-3 text-sm">
                <span className="font-medium">Chủ trọ:</span> {incident.landlordResponse}
              </p>
            )}
            {incident.status === 'RESOLVED' && (
              <button
                type="button"
                onClick={() => setReviewing(incident)}
                className="mt-4 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Kiểm tra và xác nhận
              </button>
            )}
          </li>
        ))}
      </ul>

      <Modal open={reporting} title="Báo sự cố" onClose={() => setReporting(false)}>
        {reporting && contracts.length > 0 && (
          <ReportForm
            contracts={contracts}
            onDone={(created) => {
              setReporting(false);
              setItems((current) => [created, ...(current ?? [])]);
              setNotice('Đã gửi cho chủ trọ. Bạn sẽ nhận thông báo khi có cập nhật.');
            }}
          />
        )}
      </Modal>
      <Modal open={reviewing !== null} title="Xác nhận xử lý" onClose={() => setReviewing(null)}>
        {reviewing !== null && (
          <ReviewForm
            key={reviewing.id}
            incident={reviewing}
            onDone={(updated) => {
              setReviewing(null);
              replace(updated);
              setNotice(updated.status === 'CLOSED' ? 'Cảm ơn bạn đã xác nhận.' : 'Đã báo lại cho chủ trọ.');
            }}
          />
        )}
      </Modal>
    </div>
  );
}
