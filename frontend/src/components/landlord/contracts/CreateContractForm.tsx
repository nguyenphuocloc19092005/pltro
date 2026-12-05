'use client';

import { ArrowLeft, Search, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { FormError, TextField } from '@/components/auth/form-fields';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { ApiError } from '@/lib/api/client';
import { contractsApi, type TenantSummary } from '@/lib/api/contracts';
import {
  CHARGE_TYPE_LABEL,
  landlordApi,
  UTILITY_LABEL,
  type BoardingHouseDetail,
  type BoardingHouseSummary,
} from '@/lib/api/properties';
import { contractEndDate, todayVN } from '@/lib/date-vn';
import { formatVnd } from '@/lib/format';
import { HouseSelect } from '../HouseSelect';
import { PageHeader } from '../LandlordShell';

const TERMS = [6, 12, 24];

function Step({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="grid gap-6 border-b border-line py-8 first:pt-0 lg:grid-cols-[240px_1fr]">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {description !== undefined && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function parseId(value: string | null): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function CreateContractForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [houses, setHouses] = useState<BoardingHouseSummary[]>([]);
  const [houseId, setHouseId] = useState<number | null>(parseId(searchParams.get('houseId')));
  const [detail, setDetail] = useState<BoardingHouseDetail | null>(null);
  const [roomId, setRoomId] = useState<number | null>(parseId(searchParams.get('roomId')));

  const [tenantQuery, setTenantQuery] = useState('');
  const [tenant, setTenant] = useState<TenantSummary | null>(null);
  const [tenantError, setTenantError] = useState<string | null>(null);
  const [searchingTenant, setSearchingTenant] = useState(false);

  const [startDate, setStartDate] = useState(todayVN());
  const [termMonths, setTermMonths] = useState<number | null>(12);
  const [endDate, setEndDate] = useState(contractEndDate(todayVN(), 12));
  const [rent, setRent] = useState<number | null>(null);
  const [deposit, setDeposit] = useState<number | null>(null);
  const [occupantCount, setOccupantCount] = useState(1);
  const [occupants, setOccupants] = useState<Array<{ fullName: string; phone: string }>>([]);
  const [electricIndex, setElectricIndex] = useState('');
  const [waterIndex, setWaterIndex] = useState('0');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'draft' | 'activate' | null>(null);

  useEffect(() => {
    landlordApi
      .listHouses()
      .then((list) => {
        setHouses(list);
        setHouseId((current) => current ?? list[0]?.id ?? null);
      })
      .catch(() => setError('Không tải được danh sách dãy trọ'));
  }, []);

  useEffect(() => {
    if (houseId === null) {
      return;
    }
    setDetail(null);
    landlordApi
      .getHouse(houseId)
      .then(setDetail)
      .catch(() => setError('Không tải được phòng của dãy trọ'));
  }, [houseId]);

  const availableRooms = useMemo(
    () => (detail?.rooms ?? []).filter((room) => room.status === 'AVAILABLE' || room.status === 'DEPOSITED'),
    [detail],
  );
  const room = availableRooms.find((item) => item.id === roomId) ?? null;
  const activeFees = (detail?.serviceFees ?? []).filter((fee) => fee.isActive);
  const hasWaterMeter = activeFees.some((fee) => fee.chargeType === 'METERED' && fee.utilityType === 'WATER');

  // Prefill money fields from the chosen room.
  useEffect(() => {
    if (room !== null) {
      setRent(room.basePrice);
      setDeposit(room.defaultDeposit);
      setOccupantCount((count) => Math.min(count, room.maxOccupants));
    }
  }, [room]);

  // Keep the co-occupant list in sync with the head count (main tenant not included).
  useEffect(() => {
    setOccupants((current) =>
      Array.from({ length: Math.max(0, occupantCount - 1) }, (_, index) => current[index] ?? { fullName: '', phone: '' }),
    );
  }, [occupantCount]);

  const chooseTerm = (months: number): void => {
    setTermMonths(months);
    setEndDate(contractEndDate(startDate, months));
  };

  const changeStart = (value: string): void => {
    setStartDate(value);
    if (termMonths !== null && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setEndDate(contractEndDate(value, termMonths));
    }
  };

  const findTenant = async (): Promise<void> => {
    setTenantError(null);
    setTenant(null);
    if (tenantQuery.trim().length < 5) {
      setTenantError('Nhập email hoặc số điện thoại của người thuê');
      return;
    }
    setSearchingTenant(true);
    try {
      setTenant(await contractsApi.lookupTenant(tenantQuery.trim()));
    } catch (caught) {
      setTenantError(caught instanceof ApiError ? caught.message : 'Không tìm được người thuê');
    } finally {
      setSearchingTenant(false);
    }
  };

  /** Re-runs the lookup for the selected tenant after they add their CCCD. */
  const recheckTenant = async (): Promise<void> => {
    if (tenant === null) return;
    setSearchingTenant(true);
    try {
      setTenant(await contractsApi.lookupTenant(tenant.email));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Không kiểm tra được người thuê');
    } finally {
      setSearchingTenant(false);
    }
  };

  const submit = async (activate: boolean): Promise<void> => {
    setError(null);
    if (room === null) return setError('Chọn phòng cho thuê');
    if (tenant === null) return setError('Tìm và chọn người thuê');
    if (tenant.identityComplete === false) return setError('Người thuê chưa cập nhật CCCD');
    if (endDate <= startDate) return setError('Ngày kết thúc phải sau ngày bắt đầu');
    if (rent === null) return setError('Nhập tiền thuê');
    const electric = Number(electricIndex);
    if (electricIndex.trim() === '' || !Number.isInteger(electric) || electric < 0) {
      return setError('Nhập chỉ số điện lúc bàn giao (số nguyên, đọc trên đồng hồ)');
    }
    const water = Number(waterIndex);
    if (!Number.isInteger(water) || water < 0) return setError('Chỉ số nước không hợp lệ');
    if (occupants.some((item) => item.fullName.trim().length < 2)) return setError('Nhập họ tên từng người ở cùng');

    setSubmitting(activate ? 'activate' : 'draft');
    try {
      const contract = await contractsApi.create({
        roomId: room.id,
        tenantId: tenant.id,
        startDate,
        endDate,
        monthlyRent: rent,
        depositAmount: deposit ?? 0,
        occupantCount,
        occupants: occupants.map((item) => ({
          fullName: item.fullName.trim(),
          ...(item.phone.trim() !== '' ? { phone: item.phone.trim() } : {}),
        })),
        initElectricIndex: electric,
        initWaterIndex: water,
        activate,
      });
      router.replace(`/chu-tro/hop-dong/${contract.id}`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Tạo hợp đồng không thành công');
      setSubmitting(null);
    }
  };

  const selectClass = 'h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none hover:border-ink-faint focus:border-ink';

  return (
    <>
      <PageHeader
        back={
          <Link href="/chu-tro/hop-dong" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden />
            Hợp đồng
          </Link>
        }
        title="Tạo hợp đồng thuê"
      />

      <form
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void submit(true);
        }}
        noValidate className="max-w-5xl px-5 py-8 sm:px-8">
        <Step title="Phòng cho thuê" description="Chỉ hiện phòng còn trống hoặc đã có người cọc.">
          <div className="grid gap-4 sm:grid-cols-2">
            <HouseSelect houses={houses} value={houseId} onChange={(id) => { setHouseId(id); setRoomId(null); }} />
            <div>
              <label htmlFor="contract-room" className="mb-1.5 block text-sm font-medium">
                Phòng
              </label>
              <select
                id="contract-room"
                value={roomId ?? ''}
                onChange={(event) => setRoomId(event.target.value === '' ? null : Number(event.target.value))}
                className={selectClass}
                disabled={detail === null}
              >
                <option value="">{detail === null ? 'Đang tải…' : availableRooms.length === 0 ? 'Không có phòng trống' : 'Chọn phòng'}</option>
                {availableRooms.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} ({item.areaM2} m², {formatVnd(item.basePrice)}){item.status === 'DEPOSITED' ? ', đã cọc' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Step>

        <Step title="Người thuê" description="Người thuê cần có tài khoản PLtro. Tìm chính xác theo email hoặc số điện thoại đã đăng ký.">
          {tenant === null ? (
            <div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <TextField
                    label="Email hoặc số điện thoại"
                    placeholder="nguoithue@gmail.com hoặc 0901234567"
                    value={tenantQuery}
                    onChange={(event) => setTenantQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void findTenant();
                      }
                    }}
                    error={tenantError}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void findTenant()}
                  disabled={searchingTenant}
                  className="mt-[26px] flex h-11 items-center gap-2 rounded-lg border border-line px-4 text-sm font-medium hover:border-ink"
                >
                  <Search className="size-4" aria-hidden />
                  {searchingTenant ? 'Đang tìm…' : 'Tìm'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-xl border border-brand bg-brand-soft px-4 py-3">
              <UserRound className="size-5 text-brand" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{tenant.fullName}</p>
                <p className="truncate text-sm text-ink-soft">
                  {tenant.email}
                  {tenant.phone !== null ? `, ${tenant.phone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTenant(null)}
                className="rounded-full p-1.5 text-ink-soft hover:bg-white hover:text-ink"
                aria-label="Chọn người thuê khác"
              >
                <X className="size-4" />
              </button>
            </div>
          )}
          {tenant !== null && tenant.identityComplete === false && (
            <div role="alert" className="mt-3 rounded-xl border border-amber bg-amber/10 px-4 py-3 text-sm">
              <p className="font-medium">Người thuê chưa cập nhật CCCD</p>
              <p className="mt-1 text-ink-soft">
                Hợp đồng chỉ lập được khi người thuê đã nhập số CCCD và ảnh 2 mặt (Tài khoản → Căn cước công dân). Nhắc họ
                cập nhật rồi bấm kiểm tra lại.
              </p>
              <button
                type="button"
                onClick={() => void recheckTenant()}
                disabled={searchingTenant}
                className="mt-2 rounded-full border border-line bg-white px-4 py-1.5 text-sm font-medium hover:border-ink"
              >
                {searchingTenant ? 'Đang kiểm tra…' : 'Kiểm tra lại'}
              </button>
            </div>
          )}
        </Step>

        <Step title="Thời hạn và tiền">
          <div className="flex flex-wrap gap-2">
            {TERMS.map((months) => (
              <button
                key={months}
                type="button"
                aria-pressed={termMonths === months}
                onClick={() => chooseTerm(months)}
                className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                  termMonths === months ? 'border-brand bg-brand-soft font-medium text-brand' : 'border-line hover:border-ink'
                }`}
              >
                {months} tháng
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Ngày bắt đầu" type="date" value={startDate} onChange={(event) => changeStart(event.target.value)} />
            <TextField
              label="Ngày kết thúc"
              type="date"
              value={endDate}
              onChange={(event) => {
                setEndDate(event.target.value);
                setTermMonths(null);
              }}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyInput label="Tiền thuê / tháng" value={rent} onChange={setRent} />
            <MoneyInput label="Tiền cọc" value={deposit} onChange={setDeposit} />
          </div>
        </Step>

        <Step title="Người ở" description="Dùng để tính phí theo người và đăng ký tạm trú.">
          <TextField
            label={`Số người ở (tối đa ${room?.maxOccupants ?? '—'})`}
            type="number"
            min={1}
            max={room?.maxOccupants ?? 20}
            value={String(occupantCount)}
            onChange={(event) => setOccupantCount(Math.max(1, Math.min(Number(event.target.value) || 1, room?.maxOccupants ?? 20)))}
            className="max-w-48"
          />
          {occupants.map((occupant, index) => (
            <div key={index} className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={`Người ở cùng ${index + 1}`}
                placeholder="Họ và tên"
                value={occupant.fullName}
                onChange={(event) =>
                  setOccupants((current) => current.map((item, i) => (i === index ? { ...item, fullName: event.target.value } : item)))
                }
              />
              <TextField
                label="Số điện thoại (không bắt buộc)"
                type="tel"
                value={occupant.phone}
                onChange={(event) =>
                  setOccupants((current) => current.map((item, i) => (i === index ? { ...item, phone: event.target.value } : item)))
                }
              />
            </div>
          ))}
        </Step>

        <Step title="Chỉ số bàn giao" description="Đọc trên đồng hồ ngày nhận phòng. Đây là chỉ số cũ của kỳ chốt đầu tiên.">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Chỉ số điện (kWh)"
              inputMode="numeric"
              value={electricIndex}
              onChange={(event) => setElectricIndex(event.target.value.replace(/\D/g, ''))}
            />
            <TextField
              label="Chỉ số nước (m³)"
              inputMode="numeric"
              value={waterIndex}
              onChange={(event) => setWaterIndex(event.target.value.replace(/\D/g, ''))}
              hint={hasWaterMeter ? undefined : 'Dãy trọ tính nước theo người, có thể để 0'}
            />
          </div>
        </Step>

        <Step title="Bảng giá áp dụng" description="Giá được chốt vào hợp đồng; đổi bảng giá sau này không ảnh hưởng hợp đồng này.">
          {activeFees.length === 0 ? (
            <p className="text-sm text-ink-soft">Dãy trọ chưa có phí dịch vụ nào đang áp dụng.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {activeFees.map((fee) => (
                <li key={fee.id} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                  <span>
                    {fee.name}
                    <span className="text-ink-soft">
                      , {CHARGE_TYPE_LABEL[fee.chargeType].toLowerCase()}
                      {fee.utilityType !== null ? ` (${UTILITY_LABEL[fee.utilityType].toLowerCase()})` : ''}
                    </span>
                  </span>
                  <span className="tabular font-medium">
                    {formatVnd(fee.unitPrice)}/{fee.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Step>

        <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-white/95 px-5 py-4 backdrop-blur sm:-mx-8 sm:px-8">
          <div className="mr-auto">
            <FormError message={error} />
          </div>
          <button
            type="button"
            disabled={submitting !== null || tenant?.identityComplete === false}
            onClick={() => void submit(false)}
            className="h-11 rounded-full border border-line px-5 text-sm font-medium hover:border-ink disabled:text-ink-faint"
          >
            {submitting === 'draft' ? 'Đang lưu…' : 'Lưu nháp'}
          </button>
          <button
            type="submit"
            disabled={submitting !== null || tenant?.identityComplete === false}
            className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
          >
            {submitting === 'activate' ? 'Đang tạo…' : 'Tạo và kích hoạt'}
          </button>
        </div>
      </form>
    </>
  );
}
