'use client';

interface HouseSwitcherProps {
  houses: Array<{ id: number; name: string }>;
  value: number | null;
  onChange: (houseId: number | null) => void;
}

export function HouseSwitcher({ houses, value, onChange }: HouseSwitcherProps) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-soft">
      <span className="sr-only">Chọn dãy trọ</span>
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
        className="h-10 rounded-full border border-line bg-white px-4 text-sm font-medium text-ink outline-none hover:border-ink"
      >
        <option value="">Tất cả dãy trọ</option>
        {houses.map((house) => (
          <option key={house.id} value={house.id}>
            {house.name}
          </option>
        ))}
      </select>
    </label>
  );
}
