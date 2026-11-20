'use client';

import { LocateFixed } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useId, useState, type FormEvent, type ReactNode } from 'react';
import { FormError, TextField } from '@/components/auth/form-fields';
import { ApiError } from '@/lib/api/client';
import type { BoardingHouse, BoardingHouseInput } from '@/lib/api/properties';
import type { GeoPoint } from '@/lib/types';
import { VN_BANKS, VN_PROVINCES } from '@/lib/vn-locations';

const LocationPicker = dynamic(() => import('./LocationPicker'), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-surface" />,
});

interface BoardingHouseFormProps {
  initial?: BoardingHouse;
  submitLabel: string;
  onSubmit: (input: BoardingHouseInput) => Promise<void>;
}

interface FormState {
  name: string;
  addressLine: string;
  wardName: string;
  provinceName: string;
  location: GeoPoint | null;
  billingDay: string;
  paymentDueDays: string;
  description: string;
  rules: string;
  payoutBankBin: string;
  payoutAccountNo: string;
  payoutAccountName: string;
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

function toState(house?: BoardingHouse): FormState {
  return {
    name: house?.name ?? '',
    addressLine: house?.addressLine ?? '',
    wardName: house?.wardName ?? '',
    provinceName: house?.provinceName ?? 'TP. Hồ Chí Minh',
    location: house !== undefined ? { lat: house.latitude, lng: house.longitude } : null,
    billingDay: String(house?.billingDay ?? 5),
    paymentDueDays: String(house?.paymentDueDays ?? 5),
    description: house?.description ?? '',
    rules: house?.rules ?? '',
    payoutBankBin: house?.payoutBankBin ?? '',
    payoutAccountNo: house?.payoutAccountNo ?? '',
    payoutAccountName: house?.payoutAccountName ?? '',
  };
}

function validate(state: FormState): FieldErrors {
  const errors: FieldErrors = {};
  if (state.name.trim().length < 3) errors.name = 'Tên dãy trọ ít nhất 3 ký tự';
  if (state.addressLine.trim().length < 3) errors.addressLine = 'Nhập số nhà và tên đường';
  if (state.wardName.trim().length < 2) errors.wardName = 'Nhập phường/xã';
  if (state.location === null) errors.location = 'Chọn vị trí trên bản đồ để người thuê tìm thấy phòng';
  const billingDay = Number(state.billingDay);
  if (!Number.isInteger(billingDay) || billingDay < 1 || billingDay > 28) errors.billingDay = 'Từ ngày 1 đến 28';
  const dueDays = Number(state.paymentDueDays);
  if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 31) errors.paymentDueDays = 'Từ 0 đến 31 ngày';
  if (state.payoutAccountNo !== '' && !/^\d{6,20}$/.test(state.payoutAccountNo)) errors.payoutAccountNo = 'Chỉ gồm 6-20 chữ số';
  if (state.payoutAccountNo !== '' && state.payoutBankBin === '') errors.payoutBankBin = 'Chọn ngân hàng';
  return errors;
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-6 border-b border-line py-8 first:pt-0 last:border-b-0 lg:grid-cols-[240px_1fr]">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-ink-soft">{description}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function BoardingHouseForm({ initial, submitLabel, onSubmit }: BoardingHouseFormProps) {
  const [state, setState] = useState<FormState>(() => toState(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [focusKey, setFocusKey] = useState(0);
  const ids = { province: useId(), rules: useId(), description: useId(), bank: useId() };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]): void => {
    setState((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const handleLocationChange = useCallback((point: GeoPoint) => {
    setState((current) => ({ ...current, location: point }));
    setErrors((current) => ({ ...current, location: undefined }));
  }, []);

  /** Address -> coordinates with OpenStreetMap Nominatim; the landlord can then drag the pin to the exact gate. */
  const locateAddress = async (): Promise<void> => {
    const query = [state.addressLine, state.wardName, state.provinceName].filter((part) => part.trim() !== '').join(', ');
    if (query === '') {
      return;
    }
    setLocating(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=vn&accept-language=vi&q=${encodeURIComponent(query)}`;
      const response = await fetch(url);
      const results: unknown = await response.json();
      const first: unknown = Array.isArray(results) ? results[0] : undefined;
      if (typeof first === 'object' && first !== null) {
        const record = first as Record<string, unknown>;
        handleLocationChange({ lat: Number(record['lat']), lng: Number(record['lon']) });
        setFocusKey((key) => key + 1);
      } else {
        setErrors((current) => ({ ...current, location: 'Không tìm thấy địa chỉ, hãy bấm trực tiếp lên bản đồ' }));
      }
    } catch {
      setErrors((current) => ({ ...current, location: 'Không tra được địa chỉ, hãy bấm trực tiếp lên bản đồ' }));
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setFormError(null);
    const found = validate(state);
    setErrors(found);
    if (Object.keys(found).length > 0 || state.location === null) {
      setFormError('Kiểm tra lại các ô được đánh dấu đỏ');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        name: state.name.trim(),
        addressLine: state.addressLine.trim(),
        wardName: state.wardName.trim(),
        provinceName: state.provinceName,
        latitude: Math.round(state.location.lat * 1e7) / 1e7,
        longitude: Math.round(state.location.lng * 1e7) / 1e7,
        billingDay: Number(state.billingDay),
        paymentDueDays: Number(state.paymentDueDays),
        description: state.description.trim() || null,
        rules: state.rules.trim() || null,
        payoutBankBin: state.payoutBankBin || null,
        payoutAccountNo: state.payoutAccountNo || null,
        payoutAccountName: state.payoutAccountName.trim().toUpperCase() || null,
      });
    } catch (caught) {
      setFormError(caught instanceof ApiError ? caught.message : 'Lưu không thành công, thử lại sau.');
    } finally {
      setSubmitting(false);
    }
  };

  const textareaClass =
    'w-full rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-ink';
  const selectClass = 'h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none hover:border-ink-faint focus:border-ink';

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-5xl">
      <Section title="Thông tin chung" description="Tên hiển thị trên trang tìm phòng và hóa đơn.">
        <TextField
          label="Tên dãy trọ"
          placeholder="Ví dụ: Nhà trọ An Phú"
          value={state.name}
          onChange={(event) => set('name', event.target.value)}
          error={errors.name}
        />
        <div>
          <label htmlFor={ids.description} className="mb-1.5 block text-sm font-medium">
            Giới thiệu <span className="font-normal text-ink-faint">(không bắt buộc)</span>
          </label>
          <textarea
            id={ids.description}
            rows={3}
            placeholder="Gần chợ, trường học; có camera, khóa vân tay…"
            value={state.description}
            onChange={(event) => set('description', event.target.value)}
            className={textareaClass}
          />
        </div>
      </Section>

      <Section title="Địa chỉ" description="Theo địa giới hành chính mới (tỉnh/thành và phường/xã). Vị trí trên bản đồ dùng để tính khoảng cách.">
        <TextField
          label="Số nhà, tên đường"
          placeholder="48/12 Hoàng Diệu"
          value={state.addressLine}
          onChange={(event) => set('addressLine', event.target.value)}
          error={errors.addressLine}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Phường/xã"
            placeholder="Phường Khánh Hội"
            value={state.wardName}
            onChange={(event) => set('wardName', event.target.value)}
            error={errors.wardName}
          />
          <div>
            <label htmlFor={ids.province} className="mb-1.5 block text-sm font-medium">
              Tỉnh/thành phố
            </label>
            <select
              id={ids.province}
              value={state.provinceName}
              onChange={(event) => set('provinceName', event.target.value)}
              className={selectClass}
            >
              {VN_PROVINCES.map((province) => (
                <option key={province}>{province}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Vị trí trên bản đồ</span>
            <button
              type="button"
              onClick={() => void locateAddress()}
              disabled={locating}
              className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:border-ink disabled:text-ink-faint"
            >
              <LocateFixed className="size-4" aria-hidden />
              {locating ? 'Đang tìm…' : 'Tìm theo địa chỉ'}
            </button>
          </div>
          <div
            className={`relative isolate h-72 overflow-hidden rounded-xl border ${errors.location ? 'border-danger' : 'border-line'}`}
          >
            <LocationPicker value={state.location} onChange={handleLocationChange} focusKey={focusKey} />
          </div>
          <p className={`mt-1.5 text-xs ${errors.location ? 'text-danger' : 'text-ink-faint'}`}>
            {errors.location ??
              (state.location !== null
                ? 'Kéo ghim để chỉnh đúng cổng vào.'
                : 'Bấm "Tìm theo địa chỉ" hoặc bấm trực tiếp lên bản đồ để đặt ghim.')}
          </p>
        </div>
      </Section>

      <Section title="Thu tiền hàng tháng" description="Dùng khi chốt điện nước và tạo hóa đơn tự động.">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Ngày chốt số mỗi tháng"
            type="number"
            min={1}
            max={28}
            value={state.billingDay}
            onChange={(event) => set('billingDay', event.target.value)}
            error={errors.billingDay}
            hint="Từ ngày 1 đến 28"
          />
          <TextField
            label="Hạn thanh toán (ngày)"
            type="number"
            min={0}
            max={31}
            value={state.paymentDueDays}
            onChange={(event) => set('paymentDueDays', event.target.value)}
            error={errors.paymentDueDays}
            hint="Tính từ ngày lập hóa đơn"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor={ids.bank} className="mb-1.5 block text-sm font-medium">
              Ngân hàng nhận tiền
            </label>
            <select
              id={ids.bank}
              value={state.payoutBankBin}
              onChange={(event) => set('payoutBankBin', event.target.value)}
              className={`${selectClass} ${errors.payoutBankBin ? 'border-danger' : ''}`}
            >
              <option value="">Chưa chọn</option>
              {VN_BANKS.map((bank) => (
                <option key={bank.bin} value={bank.bin}>
                  {bank.name}
                </option>
              ))}
            </select>
            {errors.payoutBankBin && <p className="mt-1.5 text-xs text-danger">{errors.payoutBankBin}</p>}
          </div>
          <TextField
            label="Số tài khoản"
            inputMode="numeric"
            value={state.payoutAccountNo}
            onChange={(event) => set('payoutAccountNo', event.target.value.replace(/\D/g, ''))}
            error={errors.payoutAccountNo}
          />
          <TextField
            label="Chủ tài khoản"
            placeholder="NGUYEN VAN A"
            value={state.payoutAccountName}
            onChange={(event) => set('payoutAccountName', event.target.value)}
          />
        </div>
      </Section>

      <Section title="Nội quy" description="Chatbot dùng nội dung này để trả lời người thuê, nên ghi rõ ràng từng dòng.">
        <div>
          <label htmlFor={ids.rules} className="sr-only">
            Nội quy
          </label>
          <textarea
            id={ids.rules}
            rows={6}
            placeholder={'Cổng đóng lúc 23:00, có khóa vân tay.\nKhông nuôi chó mèo.\nKhách ở qua đêm báo trước cho chủ trọ.'}
            value={state.rules}
            onChange={(event) => set('rules', event.target.value)}
            className={textareaClass}
          />
        </div>
      </Section>

      <div className="sticky bottom-0 -mx-5 flex items-center justify-end gap-3 border-t border-line bg-white/95 px-5 py-4 backdrop-blur sm:-mx-8 sm:px-8">
        <div className="mr-auto">
          <FormError message={formError} />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
        >
          {submitting ? 'Đang lưu…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
