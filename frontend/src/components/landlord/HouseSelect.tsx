'use client';

import { useId } from 'react';
import type { BoardingHouseSummary } from '@/lib/api/properties';

interface HouseSelectProps {
  houses: BoardingHouseSummary[];
  value: number | null;
  onChange: (houseId: number | null) => void;
  /** Adds an "all houses" option (list filters). */
  allowAll?: boolean;
  label?: string;
}

export function HouseSelect({ houses, value, onChange, allowAll = false, label = 'Dãy trọ' }: HouseSelectProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
        className="h-11 w-full min-w-56 rounded-lg border border-line bg-white px-3 text-sm outline-none hover:border-ink-faint focus:border-ink"
      >
        {allowAll && <option value="">Tất cả dãy trọ</option>}
        {!allowAll && value === null && <option value="">Chọn dãy trọ</option>}
        {houses.map((house) => (
          <option key={house.id} value={house.id}>
            {house.name}
          </option>
        ))}
      </select>
    </div>
  );
}
