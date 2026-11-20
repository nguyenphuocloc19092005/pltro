'use client';

import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { FormError, TextField } from '@/components/auth/form-fields';
import { Modal } from '@/components/ui/Modal';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { ApiError } from '@/lib/api/client';
import {
  CHARGE_TYPE_LABEL,
  landlordApi,
  UTILITY_LABEL,
  type ChargeType,
  type ServiceFee,
  type ServiceFeeInput,
  type UtilityType,
} from '@/lib/api/properties';
import { formatVnd } from '@/lib/format';

interface ServiceFeesPanelProps {
  houseId: number;
  fees: ServiceFee[];
  onChanged: (fees: ServiceFee[]) => void;
}

const DEFAULT_UNIT: Record<ChargeType, string> = {
  METERED: 'kWh',
  PER_PERSON: 'người',
  PER_ROOM: 'phòng',
  ONE_TIME: 'lần',
};

function FeeForm({
  initial,
  onSubmit,
  onCancel,
}: {
  initial?: ServiceFee;
  onSubmit: (input: ServiceFeeInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [chargeType, setChargeType] = useState<ChargeType>(initial?.chargeType ?? 'PER_ROOM');
  const [utilityType, setUtilityType] = useState<UtilityType>(initial?.utilityType ?? 'ELECTRICITY');
  const [unitPrice, setUnitPrice] = useState<number | null>(initial?.unitPrice ?? null);
  const [unit, setUnit] = useState(initial?.unit ?? 'phòng');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const typeId = useId();
  const utilityId = useId();

  const changeType = (type: ChargeType): void => {
    setChargeType(type);
    setUnit(type === 'METERED' ? (utilityType === 'WATER' ? 'm³' : 'kWh') : DEFAULT_UNIT[type]);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError(null);
    if (name.trim().length < 2 || unitPrice === null || unit.trim() === '') {
      setError('Nhập đủ tên phí, đơn giá và đơn vị');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        chargeType,
        utilityType: chargeType === 'METERED' ? utilityType : null,
        unitPrice,
        unit: unit.trim(),
        isActive: initial?.isActive ?? true,
      });
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Lưu không thành công');
      setSubmitting(false);
    }
  };

  const selectClass = 'h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none hover:border-ink-faint focus:border-ink';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <FormError message={error} />
      <TextField label="Tên phí" placeholder="Tiền điện, Wifi, Giữ xe…" value={name} onChange={(event) => setName(event.target.value)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={typeId} className="mb-1.5 block text-sm font-medium">
            Cách tính
          </label>
          <select id={typeId} value={chargeType} onChange={(event) => changeType(event.target.value as ChargeType)} className={selectClass}>
            {(Object.keys(CHARGE_TYPE_LABEL) as ChargeType[]).map((type) => (
              <option key={type} value={type}>
                {CHARGE_TYPE_LABEL[type]}
              </option>
            ))}
          </select>
        </div>
        {chargeType === 'METERED' && (
          <div>
            <label htmlFor={utilityId} className="mb-1.5 block text-sm font-medium">
              Đồng hồ
            </label>
            <select
              id={utilityId}
              value={utilityType}
              onChange={(event) => {
                const value = event.target.value as UtilityType;
                setUtilityType(value);
                setUnit(value === 'WATER' ? 'm³' : 'kWh');
              }}
              className={selectClass}
            >
              <option value="ELECTRICITY">Điện</option>
              <option value="WATER">Nước</option>
            </select>
          </div>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyInput label="Đơn giá" value={unitPrice} onChange={setUnitPrice} />
        <TextField label="Đơn vị" value={unit} onChange={(event) => setUnit(event.target.value)} />
      </div>
      <p className="text-xs text-ink-faint">
        Đổi giá chỉ áp dụng cho hợp đồng ký mới; hợp đồng cũ giữ giá lúc ký.
      </p>
      <div className="flex justify-end gap-3 border-t border-line pt-5">
        <button type="button" onClick={onCancel} className="h-11 rounded-full px-5 text-sm font-medium hover:bg-surface">
          Hủy
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
        >
          {submitting ? 'Đang lưu…' : initial !== undefined ? 'Lưu thay đổi' : 'Thêm phí'}
        </button>
      </div>
    </form>
  );
}

export function ServiceFeesPanel({ houseId, fees, onChanged }: ServiceFeesPanelProps) {
  const [editing, setEditing] = useState<{ fee?: ServiceFee } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (input: ServiceFeeInput): Promise<void> => {
    if (editing?.fee !== undefined) {
      const updated = await landlordApi.updateFee(editing.fee.id, input);
      onChanged(fees.map((fee) => (fee.id === updated.id ? updated : fee)));
    } else {
      const created = await landlordApi.createFee(houseId, input);
      onChanged([...fees, created]);
    }
    setEditing(null);
  };

  const toggleActive = async (fee: ServiceFee): Promise<void> => {
    setError(null);
    try {
      const updated = await landlordApi.updateFee(fee.id, { isActive: !fee.isActive });
      onChanged(fees.map((item) => (item.id === updated.id ? updated : item)));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Cập nhật không thành công');
    }
  };

  const handleDelete = async (fee: ServiceFee): Promise<void> => {
    if (!window.confirm(`Xóa phí "${fee.name}"?`)) {
      return;
    }
    setError(null);
    try {
      await landlordApi.deleteFee(fee.id);
      onChanged(fees.filter((item) => item.id !== fee.id));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Xóa không thành công');
    }
  };

  return (
    <section className="max-w-3xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">Áp dụng khi tạo hợp đồng và tính hóa đơn hàng tháng.</p>
        <button
          type="button"
          onClick={() => setEditing({})}
          className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          <Plus className="size-4" aria-hidden />
          Thêm phí
        </button>
      </div>

      {error !== null && <p className="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

      <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
        {fees.length === 0 && <li className="px-5 py-6 text-sm text-ink-soft">Chưa có phí dịch vụ nào.</li>}
        {fees.map((fee) => (
          <li key={fee.id} className={`flex flex-wrap items-center gap-4 px-5 py-4 ${fee.isActive ? '' : 'opacity-55'}`}>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{fee.name}</p>
              <p className="text-sm text-ink-soft">
                {CHARGE_TYPE_LABEL[fee.chargeType]}
                {fee.utilityType !== null ? ` (${UTILITY_LABEL[fee.utilityType]})` : ''}
              </p>
            </div>
            <p className="tabular font-semibold">
              {formatVnd(fee.unitPrice)}
              <span className="font-normal text-ink-soft">/{fee.unit}</span>
            </p>
            <label className="flex items-center gap-2 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={fee.isActive}
                onChange={() => void toggleActive(fee)}
                className="size-4 accent-[var(--color-brand)]"
              />
              Đang áp dụng
            </label>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setEditing({ fee })}
                className="rounded-md p-2 text-ink-soft hover:bg-surface hover:text-ink"
                aria-label={`Sửa ${fee.name}`}
              >
                <Pencil className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(fee)}
                className="rounded-md p-2 text-ink-soft hover:bg-surface hover:text-danger"
                aria-label={`Xóa ${fee.name}`}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Modal open={editing !== null} title={editing?.fee !== undefined ? `Sửa ${editing.fee.name}` : 'Thêm phí dịch vụ'} onClose={() => setEditing(null)}>
        {editing !== null && (
          <FeeForm
            key={editing.fee?.id ?? 'new'}
            initial={editing.fee}
            onSubmit={handleSubmit}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>
    </section>
  );
}
