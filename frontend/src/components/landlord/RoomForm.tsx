'use client';

import { useId, useState, type FormEvent } from 'react';
import { FormError, TextField } from '@/components/auth/form-fields';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { AMENITIES, AMENITY_FILTER_ORDER } from '@/lib/amenities';
import { ApiError } from '@/lib/api/client';
import type { Room, RoomInput } from '@/lib/api/properties';
import type { Amenity } from '@/lib/types';

interface RoomFormProps {
  initial?: Room;
  onSubmit: (input: RoomInput) => Promise<void>;
  onCancel: () => void;
}

export function RoomForm({ initial, onSubmit, onCancel }: RoomFormProps) {
  const [code, setCode] = useState(initial?.code ?? '');
  const [floor, setFloor] = useState(String(initial?.floor ?? 1));
  const [area, setArea] = useState(initial !== undefined ? String(initial.areaM2) : '');
  const [price, setPrice] = useState<number | null>(initial?.basePrice ?? null);
  const [deposit, setDeposit] = useState<number | null>(initial?.defaultDeposit ?? null);
  const [maxOccupants, setMaxOccupants] = useState(String(initial?.maxOccupants ?? 2));
  const [amenities, setAmenities] = useState<Amenity[]>(initial?.amenities ?? []);
  const [imageUrls, setImageUrls] = useState((initial?.imageUrls ?? []).join('\n'));
  const [maintenance, setMaintenance] = useState(initial?.status === 'MAINTENANCE');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const imagesId = useId();

  const statusLocked = initial !== undefined && (initial.status === 'OCCUPIED' || initial.status === 'DEPOSITED');

  const toggleAmenity = (amenity: Amenity): void =>
    setAmenities((current) => (current.includes(amenity) ? current.filter((item) => item !== amenity) : [...current, amenity]));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError(null);
    const normalizedCode = code.trim().toUpperCase();
    const areaValue = Number(area.replace(',', '.'));
    if (!/^[A-Z0-9.-]{1,20}$/.test(normalizedCode)) {
      setError('Mã phòng chỉ gồm chữ, số, dấu chấm, gạch ngang. Ví dụ: A101');
      return;
    }
    if (!Number.isFinite(areaValue) || areaValue <= 0) {
      setError('Diện tích phải lớn hơn 0');
      return;
    }
    if (price === null || price <= 0) {
      setError('Nhập giá thuê mỗi tháng');
      return;
    }
    const urls = imageUrls
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
    if (urls.some((url) => !/^https?:\/\//.test(url))) {
      setError('Mỗi dòng ảnh phải là một đường dẫn bắt đầu bằng https://');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        code: normalizedCode,
        floor: Number(floor),
        areaM2: Math.round(areaValue * 100) / 100,
        basePrice: price,
        defaultDeposit: deposit ?? price,
        maxOccupants: Number(maxOccupants),
        amenities,
        imageUrls: urls,
        status: statusLocked ? undefined : maintenance ? 'MAINTENANCE' : 'AVAILABLE',
      });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Lưu phòng không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <FormError message={error} />

      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Mã phòng" placeholder="A101" value={code} onChange={(event) => setCode(event.target.value)} />
        <TextField label="Tầng" type="number" min={-3} max={100} value={floor} onChange={(event) => setFloor(event.target.value)} />
        <TextField
          label="Diện tích (m²)"
          inputMode="decimal"
          placeholder="20"
          value={area}
          onChange={(event) => setArea(event.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MoneyInput label="Giá thuê / tháng" value={price} onChange={setPrice} />
        <MoneyInput label="Tiền cọc" value={deposit} onChange={setDeposit} />
        <TextField
          label="Ở tối đa (người)"
          type="number"
          min={1}
          max={20}
          value={maxOccupants}
          onChange={(event) => setMaxOccupants(event.target.value)}
        />
      </div>
      {deposit === null && price !== null && (
        <p className="-mt-3 text-xs text-ink-faint">Để trống tiền cọc thì mặc định bằng 1 tháng tiền phòng.</p>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Tiện ích</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {AMENITY_FILTER_ORDER.map((amenity) => {
            const meta = AMENITIES[amenity];
            const Icon = meta.icon;
            const selected = amenities.includes(amenity);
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
      </fieldset>

      <div>
        <label htmlFor={imagesId} className="mb-1.5 block text-sm font-medium">
          Ảnh phòng <span className="font-normal text-ink-faint">(mỗi dòng một đường dẫn ảnh, tối đa 10)</span>
        </label>
        <textarea
          id={imagesId}
          rows={3}
          value={imageUrls}
          onChange={(event) => setImageUrls(event.target.value)}
          placeholder="https://…"
          className="w-full rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-ink"
        />
      </div>

      {statusLocked ? (
        <p className="text-sm text-ink-soft">Phòng đang có người thuê/cọc nên trạng thái được hệ thống tự cập nhật.</p>
      ) : (
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={maintenance}
            onChange={(event) => setMaintenance(event.target.checked)}
            className="size-4 accent-[var(--color-brand)]"
          />
          Đang sửa chữa, tạm không cho thuê
        </label>
      )}

      <div className="flex justify-end gap-3 border-t border-line pt-5">
        <button type="button" onClick={onCancel} className="h-11 rounded-full px-5 text-sm font-medium hover:bg-surface">
          Hủy
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
        >
          {submitting ? 'Đang lưu…' : initial !== undefined ? 'Lưu thay đổi' : 'Thêm phòng'}
        </button>
      </div>
    </form>
  );
}
