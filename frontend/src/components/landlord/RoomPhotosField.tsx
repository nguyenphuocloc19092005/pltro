'use client';

import { ImagePlus, Link2, Loader2, Star, X } from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';
import { ApiError } from '@/lib/api/client';
import { landlordApi, MAX_ROOM_PHOTO_BYTES, MAX_ROOM_PHOTOS, ROOM_PHOTO_TYPES } from '@/lib/api/properties';

interface RoomPhotosFieldProps {
  value: string[];
  onChange: (urls: string[]) => void;
  /** Lets the parent block "Save" while files are still uploading. */
  onUploadingChange: (uploading: boolean) => void;
}

/** Room photo manager: upload from the computer or paste a link; the first photo is the cover. */
export function RoomPhotosField({ value, onChange, onUploadingChange }: RoomPhotosFieldProps) {
  const inputId = useId();
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [showLink, setShowLink] = useState(false);

  const remaining = MAX_ROOM_PHOTOS - value.length;

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    setError(null);
    if (files.length > remaining) {
      setError(`Chỉ thêm được ${remaining} ảnh nữa (tối đa ${MAX_ROOM_PHOTOS}).`);
      return;
    }
    const invalid = files.find((file) => !ROOM_PHOTO_TYPES.includes(file.type));
    if (invalid !== undefined) {
      setError(`"${invalid.name}" không đúng định dạng. Chỉ nhận JPG, PNG hoặc WEBP.`);
      return;
    }
    const tooBig = files.find((file) => file.size > MAX_ROOM_PHOTO_BYTES);
    if (tooBig !== undefined) {
      setError(`"${tooBig.name}" lớn hơn 5 MB. Hãy giảm kích thước ảnh rồi thử lại.`);
      return;
    }

    setUploading(files.length);
    onUploadingChange(true);
    try {
      const { urls } = await landlordApi.uploadRoomPhotos(files);
      onChange([...value, ...urls].slice(0, MAX_ROOM_PHOTOS));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Tải ảnh lên không thành công');
    } finally {
      setUploading(0);
      onUploadingChange(false);
    }
  };

  const addLink = (): void => {
    const url = link.trim();
    if (!/^https?:\/\/\S+$/.test(url)) {
      setError('Đường dẫn ảnh phải bắt đầu bằng https://');
      return;
    }
    if (value.includes(url)) {
      setError('Ảnh này đã có trong danh sách.');
      return;
    }
    if (remaining <= 0) {
      setError(`Tối đa ${MAX_ROOM_PHOTOS} ảnh.`);
      return;
    }
    setError(null);
    onChange([...value, url]);
    setLink('');
    setShowLink(false);
  };

  const makeCover = (index: number): void => {
    const next = [...value];
    const [photo] = next.splice(index, 1);
    onChange([photo, ...next]);
  };

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">
          Ảnh phòng <span className="font-normal text-ink-faint">({value.length}/{MAX_ROOM_PHOTOS}, ảnh đầu tiên là ảnh bìa)</span>
        </p>
        <button
          type="button"
          onClick={() => setShowLink((current) => !current)}
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft hover:text-ink"
        >
          <Link2 className="size-3.5" aria-hidden />
          Dán link ảnh
        </button>
      </div>

      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((url, index) => (
          <li key={url} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-line bg-surface">
            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded or remote listing photo */}
            <img src={url} alt={`Ảnh ${index + 1}`} className="size-full object-cover" />
            {index === 0 ? (
              <span className="absolute left-1.5 top-1.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold shadow-sm">
                Ảnh bìa
              </span>
            ) : (
              <button
                type="button"
                onClick={() => makeCover(index)}
                className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium opacity-0 shadow-sm transition-opacity focus:opacity-100 group-hover:opacity-100"
              >
                <Star className="size-3" aria-hidden />
                Đặt làm bìa
              </button>
            )}
            <button
              type="button"
              onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}
              className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-ink/70 text-white hover:bg-ink"
              aria-label={`Xóa ảnh ${index + 1}`}
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </li>
        ))}

        {uploading > 0 &&
          Array.from({ length: uploading }, (_, index) => (
            <li
              key={`uploading-${index}`}
              className="flex aspect-[4/3] items-center justify-center rounded-lg border border-line bg-surface text-ink-faint"
            >
              <Loader2 className="size-5 animate-spin" aria-label="Đang tải ảnh" />
            </li>
          ))}

        {remaining > 0 && uploading === 0 && (
          <li>
            <label
              htmlFor={inputId}
              className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-ink-faint text-xs text-ink-soft transition-colors hover:border-ink hover:text-ink"
            >
              <ImagePlus className="size-5" aria-hidden />
              Thêm ảnh
            </label>
            <input
              id={inputId}
              type="file"
              accept={ROOM_PHOTO_TYPES.join(',')}
              multiple
              onChange={(event) => void handleFiles(event)}
              className="sr-only"
            />
          </li>
        )}
      </ul>

      {showLink && (
        <div className="mt-2 flex gap-2">
          <label htmlFor={`${inputId}-link`} className="sr-only">
            Đường dẫn ảnh
          </label>
          <input
            id={`${inputId}-link`}
            type="url"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addLink();
              }
            }}
            placeholder="https://…"
            className="h-10 flex-1 rounded-lg border border-line px-3 text-sm outline-none placeholder:text-ink-faint focus:border-ink"
          />
          <button type="button" onClick={addLink} className="h-10 rounded-lg border border-line px-4 text-sm font-medium hover:border-ink">
            Thêm
          </button>
        </div>
      )}

      <p className="mt-1.5 text-xs text-ink-faint">JPG, PNG hoặc WEBP, tối đa 5 MB mỗi ảnh. Ảnh rõ, đủ sáng giúp phòng được xem nhiều hơn.</p>
      {error !== null && (
        <p role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
