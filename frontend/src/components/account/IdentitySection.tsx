'use client';

import { CheckCircle2, Camera, ShieldCheck } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { FormError } from '@/components/auth/form-fields';
import { IdentityPhoto } from '@/components/identity/IdentityPhoto';
import { ApiError } from '@/lib/api/client';
import {
  IDENTITY_PHOTO_TYPES,
  identityApi,
  MAX_IDENTITY_PHOTO_BYTES,
  SIDE_LABEL,
  type IdentitySide,
  type IdentityStatus,
} from '@/lib/api/identity';

interface PickedFile {
  file: File;
  previewUrl: string;
}

function PhotoPicker({
  side,
  picked,
  hasExisting,
  version,
  onPick,
}: {
  side: IdentitySide;
  picked: PickedFile | null;
  hasExisting: boolean;
  version: string | null;
  onPick: (side: IdentitySide, file: File | null, error: string | null) => void;
}) {
  const inputId = useId();

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (file === null) return;
    if (!IDENTITY_PHOTO_TYPES.includes(file.type)) {
      onPick(side, null, 'Ảnh CCCD chỉ nhận JPG, PNG hoặc WEBP.');
      return;
    }
    if (file.size > MAX_IDENTITY_PHOTO_BYTES) {
      onPick(side, null, 'Ảnh CCCD tối đa 5 MB.');
      return;
    }
    onPick(side, file, null);
  };

  return (
    <div>
      {picked !== null ? (
        <figure>
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
          <img src={picked.previewUrl} alt={SIDE_LABEL[side]} className="aspect-[85.6/54] w-full rounded-lg border border-line object-cover" />
          <figcaption className="mt-1 text-xs text-ink-soft">{SIDE_LABEL[side]} (ảnh mới, chưa lưu)</figcaption>
        </figure>
      ) : hasExisting ? (
        <IdentityPhoto label={SIDE_LABEL[side]} load={() => identityApi.photo(side)} version={version} />
      ) : (
        <label
          htmlFor={inputId}
          className="flex aspect-[85.6/54] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-ink-faint text-sm text-ink-soft hover:border-ink hover:text-ink"
        >
          <Camera className="size-5" aria-hidden />
          {SIDE_LABEL[side]}
        </label>
      )}
      {(picked !== null || hasExisting) && (
        <label htmlFor={inputId} className="mt-1 inline-block cursor-pointer text-xs font-medium text-brand hover:underline">
          Chọn ảnh khác
        </label>
      )}
      <input
        id={inputId}
        type="file"
        accept={IDENTITY_PHOTO_TYPES.join(',')}
        capture="environment"
        onChange={handleChange}
        className="sr-only"
      />
    </div>
  );
}

/** Tenant CCCD: required by landlords before a contract can be created. */
export function IdentitySection() {
  const [status, setStatus] = useState<IdentityStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [citizenId, setCitizenId] = useState('');
  const [editingNumber, setEditingNumber] = useState(false);
  const [photos, setPhotos] = useState<Record<IdentitySide, PickedFile | null>>({ front: null, back: null });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    identityApi
      .status()
      .then((result) => {
        setStatus(result);
        setEditingNumber(result.citizenIdMasked === null);
      })
      .catch((caught: unknown) => setLoadError(caught instanceof ApiError ? caught.message : 'Không tải được thông tin CCCD'));
  }, []);

  // Local previews are revoked when replaced (see pick) and when the page closes.
  const previewUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  if (loadError !== null) {
    return <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{loadError}</p>;
  }
  if (status === null) {
    return <div className="h-40 animate-pulse rounded-lg bg-surface" />;
  }

  const pick = (side: IdentitySide, file: File | null, problem: string | null): void => {
    setSaved(false);
    setError(problem);
    if (file === null) return;
    const previous = photos[side];
    if (previous !== null) {
      URL.revokeObjectURL(previous.previewUrl);
      previewUrls.current.delete(previous.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    previewUrls.current.add(previewUrl);
    setPhotos((current) => ({ ...current, [side]: { file, previewUrl } }));
  };

  const digits = citizenId.replace(/\D/g, '');
  const hasChanges = (editingNumber && digits !== '') || photos.front !== null || photos.back !== null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (editingNumber && digits.length !== 12) {
      setError('Số CCCD gồm đúng 12 chữ số.');
      return;
    }
    if (!status.hasFront && photos.front === null) {
      setError('Chụp hoặc chọn ảnh mặt trước CCCD.');
      return;
    }
    if (!status.hasBack && photos.back === null) {
      setError('Chụp hoặc chọn ảnh mặt sau CCCD.');
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await identityApi.update({
        citizenId: editingNumber ? digits : undefined,
        front: photos.front?.file,
        back: photos.back?.file,
      });
      setStatus(updated);
      setPhotos({ front: null, back: null });
      setCitizenId('');
      setEditingNumber(false);
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Lưu CCCD không thành công');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
      {status.complete ? (
        <p className="flex items-center gap-2 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          Đã đủ thông tin, chủ trọ có thể lập hợp đồng cho bạn.
        </p>
      ) : (
        <p className="rounded-lg bg-amber/15 px-3 py-2 text-sm">
          Chủ trọ cần số CCCD và ảnh 2 mặt để lập hợp đồng và đăng ký tạm trú cho bạn.
        </p>
      )}
      <FormError message={error} />
      {saved && <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand">Đã lưu CCCD.</p>}

      <div>
        <label htmlFor="citizen-id" className="mb-1.5 block text-sm font-medium">
          Số CCCD
        </label>
        {editingNumber ? (
          <input
            id="citizen-id"
            inputMode="numeric"
            autoComplete="off"
            maxLength={15}
            value={citizenId}
            onChange={(event) => {
              setSaved(false);
              setCitizenId(event.target.value);
            }}
            placeholder="12 chữ số, ví dụ 079204001234"
            className="h-11 w-full rounded-lg border border-line px-3.5 text-sm tracking-wider outline-none placeholder:tracking-normal placeholder:text-ink-faint focus:border-ink"
          />
        ) : (
          <div className="flex h-11 items-center justify-between rounded-lg border border-line bg-surface px-3.5 text-sm">
            <span id="citizen-id" className="tabular tracking-wider">
              {status.citizenIdMasked}
            </span>
            <button type="button" onClick={() => setEditingNumber(true)} className="text-xs font-medium text-brand hover:underline">
              Đổi số
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(['front', 'back'] as const).map((side) => (
          <PhotoPicker
            key={side}
            side={side}
            picked={photos[side]}
            hasExisting={side === 'front' ? status.hasFront : status.hasBack}
            version={status.updatedAt}
            onPick={pick}
          />
        ))}
      </div>

      <p className="flex items-start gap-2 text-xs text-ink-soft">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        Số CCCD được mã hóa. Ảnh không công khai, chỉ bạn và chủ trọ của phòng bạn đang ký hợp đồng mới xem được.
      </p>

      <button
        type="submit"
        disabled={saving || !hasChanges}
        className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
      >
        {saving ? 'Đang lưu…' : 'Lưu CCCD'}
      </button>
    </form>
  );
}
