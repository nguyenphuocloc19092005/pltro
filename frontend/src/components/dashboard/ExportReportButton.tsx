'use client';

import { Download, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { downloadLandlordReport } from '@/lib/api/reports';

const RANGES = [
  { months: 3, label: '3 tháng gần nhất' },
  { months: 6, label: '6 tháng gần nhất' },
  { months: 12, label: '12 tháng gần nhất' },
  { months: 24, label: '24 tháng gần nhất' },
];

/** Downloads an Excel file with revenue by month, invoices and contracts for the selected house. */
export function ExportReportButton({ boardingHouseId }: { boardingHouseId: number | null }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent | KeyboardEvent): void => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const download = async (months: number): Promise<void> => {
    setOpen(false);
    setBusy(true);
    setError(null);
    try {
      await downloadLandlordReport({ boardingHouseId: boardingHouseId ?? undefined, months });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Xuất báo cáo không thành công');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={busy}
        aria-expanded={open}
        className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium hover:border-ink disabled:text-ink-faint"
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
        {busy ? 'Đang xuất…' : 'Xuất Excel'}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-line bg-white p-2 shadow-float">
          <p className="px-3 py-2 text-xs text-ink-soft">Gồm 3 trang tính: doanh thu theo tháng, hóa đơn và hợp đồng.</p>
          {RANGES.map((range) => (
            <button
              key={range.months}
              type="button"
              onClick={() => void download(range.months)}
              className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface"
            >
              {range.label}
            </button>
          ))}
        </div>
      )}
      {error !== null && <p className="absolute right-0 top-12 w-64 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>}
    </div>
  );
}
