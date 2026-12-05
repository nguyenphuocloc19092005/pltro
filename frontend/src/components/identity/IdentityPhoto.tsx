'use client';

import { ImageOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';

interface IdentityPhotoProps {
  label: string;
  /** Private image: fetched with the access token and shown through an object URL. */
  load: () => Promise<Blob>;
  /** Change it to refetch after an upload. */
  version?: string | null;
}

/** CCCD photo thumbnail (credit-card ratio) that opens full size on click. */
export function IdentityPhoto({ label, load, version = null }: IdentityPhotoProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let created: string | null = null;
    setUrl(null);
    setFailed(false);
    load()
      .then((blob) => {
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setUrl(created);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (created !== null) URL.revokeObjectURL(created);
    };
    // `load` is recreated on every render by callers; `version` decides when to refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  return (
    <figure>
      {failed ? (
        <div className="flex aspect-[85.6/54] items-center justify-center rounded-lg border border-line bg-surface text-ink-faint" title="Không tải được ảnh">
          <ImageOff className="size-5" aria-hidden />
        </div>
      ) : url === null ? (
        <div className="aspect-[85.6/54] animate-pulse rounded-lg bg-surface" />
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="block w-full overflow-hidden rounded-lg border border-line"
          aria-label={`Xem lớn ${label.toLowerCase()}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- private blob URL */}
          <img src={url} alt={label} className="aspect-[85.6/54] w-full object-cover" />
        </button>
      )}
      <figcaption className="mt-1 text-xs text-ink-soft">{label}</figcaption>
      {url !== null && (
        <Modal open={open} title={label} onClose={() => setOpen(false)} size="lg">
          {/* eslint-disable-next-line @next/next/no-img-element -- private blob URL */}
          <img src={url} alt={label} className="w-full rounded-lg" />
        </Modal>
      )}
    </figure>
  );
}
