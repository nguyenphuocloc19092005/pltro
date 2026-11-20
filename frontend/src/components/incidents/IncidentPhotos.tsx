'use client';

import { ImageOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { incidentImage } from '@/lib/api/incidents';

interface IncidentPhotosProps {
  incidentId: number;
  count: number;
}

/** Photos are behind auth, so they are fetched as blobs and shown through object URLs. */
export function IncidentPhotos({ incidentId, count }: IncidentPhotosProps) {
  const [urls, setUrls] = useState<Array<string | null>>([]);
  const [viewing, setViewing] = useState<number | null>(null);

  useEffect(() => {
    if (count === 0) {
      return;
    }
    let cancelled = false;
    const created: string[] = [];
    void Promise.all(
      Array.from({ length: count }, (_, index) =>
        incidentImage(incidentId, index)
          .then((blob) => {
            const url = URL.createObjectURL(blob);
            created.push(url);
            return url;
          })
          .catch(() => null),
      ),
    ).then((result) => {
      if (!cancelled) setUrls(result);
    });
    return () => {
      cancelled = true;
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [incidentId, count]);

  if (count === 0) {
    return null;
  }

  const current: string | null | undefined = viewing !== null ? urls[viewing] : null;

  return (
    <>
      <ul className="flex flex-wrap gap-2" aria-label="Ảnh sự cố">
        {Array.from({ length: count }, (_, index) => {
          const url: string | null | undefined = urls[index];
          return (
            <li key={index}>
              {url === undefined ? (
                <div className="size-20 animate-pulse rounded-lg bg-surface" />
              ) : url === null ? (
                <div className="flex size-20 items-center justify-center rounded-lg bg-surface text-ink-faint" title="Không tải được ảnh">
                  <ImageOff className="size-5" aria-hidden />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setViewing(index)}
                  className="block size-20 overflow-hidden rounded-lg ring-1 ring-line hover:ring-ink"
                  aria-label={`Xem ảnh ${index + 1}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
                  <img src={url} alt="" className="size-full object-cover" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Modal open={viewing !== null} title={`Ảnh ${viewing !== null ? viewing + 1 : ''}/${count}`} onClose={() => setViewing(null)} size="lg">
        {current !== null && current !== undefined && (
          // eslint-disable-next-line @next/next/no-img-element -- blob URL
          <img src={current} alt={`Ảnh sự cố ${viewing !== null ? viewing + 1 : ''}`} className="mx-auto max-h-[70dvh] rounded-lg object-contain" />
        )}
      </Modal>
    </>
  );
}
