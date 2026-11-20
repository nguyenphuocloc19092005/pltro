'use client';

import { useId } from 'react';

interface MoneyInputProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  suffix?: string;
  error?: string | null;
  required?: boolean;
}

const formatter = new Intl.NumberFormat('vi-VN');

/** VND input that shows thousand separators while typing ("3.500.000") and emits an integer. */
export function MoneyInput({ label, value, onChange, suffix = '₫', error, required }: MoneyInputProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div
        className={`flex h-11 items-center rounded-lg border bg-white pr-3.5 focus-within:border-ink ${
          error ? 'border-danger' : 'border-line hover:border-ink-faint'
        }`}
      >
        <input
          id={id}
          inputMode="numeric"
          required={required}
          aria-invalid={error ? true : undefined}
          value={value === null ? '' : formatter.format(value)}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, '');
            onChange(digits === '' ? null : Number(digits.slice(0, 13)));
          }}
          className="tabular h-full min-w-0 flex-1 rounded-lg bg-transparent px-3.5 text-sm outline-none"
        />
        <span className="text-sm text-ink-faint">{suffix}</span>
      </div>
      {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
    </div>
  );
}
