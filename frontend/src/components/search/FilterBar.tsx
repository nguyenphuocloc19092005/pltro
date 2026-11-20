'use client';

import { AMENITIES, AMENITY_FILTER_ORDER } from '@/lib/amenities';
import { countActiveFilters, DEFAULT_FILTERS } from '@/lib/filter-rooms';
import { formatVndShort } from '@/lib/format';
import type { Amenity, RoomFilters, SortOption } from '@/lib/types';
import { FilterPopover } from './FilterPopover';

interface FilterBarProps {
  filters: RoomFilters;
  onChange: (next: RoomFilters) => void;
}

const PRICE_PRESETS: Array<{ label: string; min: number | null; max: number | null }> = [
  { label: 'Dưới 2 triệu', min: null, max: 2_000_000 },
  { label: '2 - 3 triệu', min: 2_000_000, max: 3_000_000 },
  { label: '3 - 4 triệu', min: 3_000_000, max: 4_000_000 },
  { label: '4 - 6 triệu', min: 4_000_000, max: 6_000_000 },
  { label: 'Trên 6 triệu', min: 6_000_000, max: null },
];

const AREA_PRESETS: Array<number | null> = [null, 15, 20, 25, 30];

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'nearest', label: 'Gần trường nhất' },
  { value: 'price-asc', label: 'Giá thấp đến cao' },
  { value: 'price-desc', label: 'Giá cao đến thấp' },
  { value: 'newest', label: 'Mới đăng' },
];

function priceLabel(filters: RoomFilters): string | null {
  const { minPrice, maxPrice } = filters;
  if (minPrice !== null && maxPrice !== null) {
    return `${formatVndShort(minPrice)} - ${formatVndShort(maxPrice)}`;
  }
  if (maxPrice !== null) {
    return `Dưới ${formatVndShort(maxPrice)}`;
  }
  if (minPrice !== null) {
    return `Từ ${formatVndShort(minPrice)}`;
  }
  return null;
}

/** Converts the "triệu" text input into VND; empty input clears the bound. */
function parseMillion(value: string): number | null {
  const normalized = value.replace(',', '.').trim();
  if (normalized === '') {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 1_000_000) : null;
}

export function FilterBar({ filters, onChange }: FilterBarProps) {
  const activeCount = countActiveFilters(filters);

  const toggleAmenity = (amenity: Amenity): void => {
    const amenities = filters.amenities.includes(amenity)
      ? filters.amenities.filter((item) => item !== amenity)
      : [...filters.amenities, amenity];
    onChange({ ...filters, amenities });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterPopover label="Giá" valueLabel={priceLabel(filters)}>
        <p className="mb-3 text-sm font-semibold">Giá thuê mỗi tháng</p>
        <div className="flex flex-col gap-1">
          {PRICE_PRESETS.map((preset) => {
            const selected = filters.minPrice === preset.min && filters.maxPrice === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ ...filters, minPrice: preset.min, maxPrice: preset.max })}
                className={`rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  selected ? 'bg-brand-soft font-medium text-brand' : 'hover:bg-surface'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
          {(['minPrice', 'maxPrice'] as const).map((key) => (
            <label key={key} className="text-xs text-ink-soft">
              {key === 'minPrice' ? 'Từ (triệu)' : 'Đến (triệu)'}
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step={0.1}
                value={filters[key] !== null ? (filters[key] ?? 0) / 1_000_000 : ''}
                onChange={(event) => {
                  const value = parseMillion(event.target.value);
                  onChange(key === 'minPrice' ? { ...filters, minPrice: value } : { ...filters, maxPrice: value });
                }}
                className="mt-1 h-10 w-full rounded-lg border border-line px-3 text-sm text-ink outline-none focus:border-ink"
              />
            </label>
          ))}
        </div>
      </FilterPopover>

      <FilterPopover label="Diện tích" valueLabel={filters.minArea !== null ? `Từ ${filters.minArea} m²` : null}>
        <p className="mb-3 text-sm font-semibold">Diện tích tối thiểu</p>
        <div className="flex flex-wrap gap-2">
          {AREA_PRESETS.map((area) => {
            const selected = filters.minArea === area;
            return (
              <button
                key={area ?? 'any'}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange({ ...filters, minArea: area })}
                className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                  selected ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-line hover:border-ink'
                }`}
              >
                {area === null ? 'Bất kỳ' : `Từ ${area} m²`}
              </button>
            );
          })}
        </div>
      </FilterPopover>

      <FilterPopover
        label="Tiện ích"
        valueLabel={filters.amenities.length > 0 ? `Tiện ích (${filters.amenities.length})` : null}
      >
        <p className="mb-3 text-sm font-semibold">Phòng phải có</p>
        <div className="grid grid-cols-2 gap-2">
          {AMENITY_FILTER_ORDER.map((amenity) => {
            const meta = AMENITIES[amenity];
            const Icon = meta.icon;
            const selected = filters.amenities.includes(amenity);
            return (
              <button
                key={amenity}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleAmenity(amenity)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  selected ? 'border-brand bg-brand-soft text-brand' : 'border-line hover:border-ink'
                }`}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {meta.label}
              </button>
            );
          })}
        </div>
      </FilterPopover>

      {activeCount > 0 && (
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_FILTERS, keyword: filters.keyword, sort: filters.sort })}
          className="h-9 rounded-full px-3 text-sm font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline"
        >
          Xóa bộ lọc
        </button>
      )}

      <label className="ml-auto flex items-center gap-2 text-sm text-ink-soft">
        Sắp xếp
        <select
          value={filters.sort}
          onChange={(event) => onChange({ ...filters, sort: event.target.value as SortOption })}
          className="h-9 rounded-full border border-line bg-white px-3 text-sm font-medium text-ink outline-none hover:border-ink"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
