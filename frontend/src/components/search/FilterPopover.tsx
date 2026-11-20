'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface FilterPopoverProps {
  label: string;
  /** Shown instead of the label when the filter is set, e.g. "2 - 3 tr". */
  valueLabel?: string | null;
  children: ReactNode;
  align?: 'left' | 'right';
}

/** Pill button + panel. Closes on outside click and Escape, returns focus to the trigger. */
export function FilterPopover({ label, valueLabel, children, align = 'left' }: FilterPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const isActive = valueLabel !== undefined && valueLabel !== null;

  useEffect(() => {
    if (!open) {
      return;
    }
    const handlePointer = (event: PointerEvent): void => {
      if (containerRef.current !== null && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={`flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors ${
          isActive ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-ink'
        }`}
      >
        {isActive ? valueLabel : label}
        <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={label}
          className={`absolute top-11 z-[1100] w-80 rounded-2xl border border-line bg-white p-5 shadow-float ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
