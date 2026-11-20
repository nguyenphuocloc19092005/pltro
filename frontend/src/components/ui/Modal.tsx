'use client';

import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Wider panel for forms with two columns. */
  size?: 'md' | 'lg';
}

/** Native <dialog>: focus trap, Escape and backdrop handled by the browser. */
export function Modal({ open, title, onClose, children, size = 'md' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        // Click on the backdrop (the dialog element itself, outside the panel) closes it.
        if (event.target === ref.current) {
          onClose();
        }
      }}
      className={`m-auto w-[calc(100vw-2rem)] rounded-2xl border border-line bg-white p-0 text-ink shadow-float backdrop:bg-ink/40 ${
        size === 'lg' ? 'max-w-2xl' : 'max-w-lg'
      }`}
    >
      {open && (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto">
          <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-6 py-4">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2 text-ink-soft hover:bg-surface hover:text-ink"
              aria-label="Đóng"
            >
              <X className="size-5" />
            </button>
          </header>
          <div className="px-6 py-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
