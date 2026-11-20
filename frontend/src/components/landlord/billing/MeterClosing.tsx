'use client';

import { FileText, Gauge } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import {
  billingApi,
  parseClosingErrors,
  type ClosePeriodResult,
  type ClosingDraftRow,
  type MeterDraft,
  type MeterInput,
} from '@/lib/api/contracts';
import { openInvoicePdf } from '@/lib/api/invoices';
import { landlordApi, type BoardingHouseSummary, type UtilityType } from '@/lib/api/properties';
import { currentPeriodVN } from '@/lib/date-vn';
import { formatMonthLong, formatVnd } from '@/lib/format';
import { HouseSelect } from '../HouseSelect';
import { PageHeader } from '../LandlordShell';

interface MeterEntry {
  newIndex: string;
  replaced: boolean;
  replacedFinalIndex: string;
}

type Entries = Record<string, MeterEntry>;

const UTILITIES: Array<{ type: UtilityType; label: string; unit: string; field: 'electricity' | 'water' }> = [
  { type: 'ELECTRICITY', label: 'Điện', unit: 'kWh', field: 'electricity' },
  { type: 'WATER', label: 'Nước', unit: 'm³', field: 'water' },
];

const key = (roomId: number, type: UtilityType): string => `${roomId}:${type}`;
const emptyEntry: MeterEntry = { newIndex: '', replaced: false, replacedFinalIndex: '' };

/** Returns consumption, or an error message, or null when nothing was typed yet. */
function evaluate(oldIndex: number, entry: MeterEntry): { consumption: number } | { error: string } | null {
  if (entry.newIndex === '') {
    return null;
  }
  const newIndex = Number(entry.newIndex);
  if (entry.replaced) {
    const finalIndex = Number(entry.replacedFinalIndex);
    if (entry.replacedFinalIndex === '' || finalIndex < oldIndex) {
      return { error: `Chỉ số cuối đồng hồ cũ phải ≥ ${oldIndex}` };
    }
    return { consumption: finalIndex - oldIndex + newIndex };
  }
  if (newIndex < oldIndex) {
    return { error: `Nhỏ hơn chỉ số cũ (${oldIndex})` };
  }
  return { consumption: newIndex - oldIndex };
}

async function openPdf(invoiceId: number, setMessage: (message: string) => void): Promise<void> {
  const message = await openInvoicePdf(invoiceId);
  if (message !== null) {
    setMessage(message);
  }
}

export function MeterClosing() {
  const [houses, setHouses] = useState<BoardingHouseSummary[]>([]);
  const [houseId, setHouseId] = useState<number | null>(null);
  const [period, setPeriod] = useState(currentPeriodVN());
  const [rows, setRows] = useState<ClosingDraftRow[] | null>(null);
  const [entries, setEntries] = useState<Entries>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<Map<number, string[]>>(new Map());
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ClosePeriodResult | null>(null);
  const [pdfMessage, setPdfMessage] = useState<string | null>(null);

  useEffect(() => {
    landlordApi
      .listHouses()
      .then((list) => {
        setHouses(list);
        setHouseId((current) => current ?? list[0]?.id ?? null);
      })
      .catch(() => setLoadError('Không tải được danh sách dãy trọ'));
  }, []);

  useEffect(() => {
    if (houseId === null || !/^\d{4}-\d{2}$/.test(period)) {
      return;
    }
    setRows(null);
    setEntries({});
    setServerErrors(new Map());
    setResult(null);
    setLoadError(null);
    billingApi
      .getClosingDraft(houseId, period)
      .then(setRows)
      .catch((caught: unknown) => setLoadError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách phòng'));
  }, [houseId, period]);

  const openRows = useMemo(() => (rows ?? []).filter((row) => !row.invoiceIssued), [rows]);

  const updateEntry = (roomId: number, type: UtilityType, patch: Partial<MeterEntry>): void => {
    setEntries((current) => ({ ...current, [key(roomId, type)]: { ...(current[key(roomId, type)] ?? emptyEntry), ...patch } }));
    setServerErrors((current) => {
      const next = new Map(current);
      next.delete(roomId);
      return next;
    });
  };

  /** A row is submitted when every one of its meters has a valid new index (rows without meters always are). */
  const readyRows = openRows.filter((row) =>
    row.meters.every((meter) => {
      const evaluation = evaluate(meter.oldIndex, entries[key(row.roomId, meter.utilityType)] ?? emptyEntry);
      return evaluation !== null && 'consumption' in evaluation;
    }),
  );
  const hasInvalid = openRows.some((row) =>
    row.meters.some((meter) => {
      const evaluation = evaluate(meter.oldIndex, entries[key(row.roomId, meter.utilityType)] ?? emptyEntry);
      return evaluation !== null && 'error' in evaluation;
    }),
  );

  const submit = async (): Promise<void> => {
    if (houseId === null || readyRows.length === 0) {
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setServerErrors(new Map());
    try {
      const readings = readyRows.map((row) => {
        const reading: { roomId: number; electricity?: MeterInput; water?: MeterInput } = { roomId: row.roomId };
        for (const meter of row.meters) {
          const entry = entries[key(row.roomId, meter.utilityType)] ?? emptyEntry;
          const input: MeterInput = {
            newIndex: Number(entry.newIndex),
            ...(entry.replaced ? { isMeterReplaced: true, replacedFinalIndex: Number(entry.replacedFinalIndex) } : {}),
          };
          if (meter.utilityType === 'ELECTRICITY') reading.electricity = input;
          else reading.water = input;
        }
        return reading;
      });
      setResult(await billingApi.closePeriod(houseId, { period, readings }));
      setRows(await billingApi.getClosingDraft(houseId, period));
      setEntries({});
    } catch (caught) {
      if (caught instanceof ApiError) {
        const rowErrors = parseClosingErrors(caught.body);
        if (rowErrors.length > 0) {
          const byRoom = new Map<number, string[]>();
          for (const item of rowErrors) {
            byRoom.set(item.roomId, [...(byRoom.get(item.roomId) ?? []), item.message]);
          }
          setServerErrors(byRoom);
        }
        setFormError(caught.message);
      } else {
        setFormError('Chốt số không thành công');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = (invalid: boolean): string =>
    `tabular h-10 w-28 rounded-lg border px-3 text-right text-sm outline-none focus:border-ink ${
      invalid ? 'border-danger bg-danger-soft/40' : 'border-line hover:border-ink-faint'
    }`;

  return (
    <>
      <PageHeader
        title="Chốt điện nước"
        description="Nhập chỉ số mới trên đồng hồ. Hệ thống tự tính tiền theo bảng giá của từng hợp đồng, tạo hóa đơn PDF và báo cho người thuê."
      />

      <div className="px-5 py-6 sm:px-8">
        <div className="mb-6 flex flex-wrap items-end gap-4">
          <div className="w-64">
            <HouseSelect houses={houses} value={houseId} onChange={setHouseId} />
          </div>
          <div>
            <label htmlFor="closing-period" className="mb-1.5 block text-sm font-medium">
              Kỳ
            </label>
            <input
              id="closing-period"
              type="month"
              value={period}
              max={currentPeriodVN()}
              onChange={(event) => setPeriod(event.target.value)}
              className="h-11 rounded-lg border border-line px-3 text-sm outline-none hover:border-ink-faint focus:border-ink"
            />
          </div>
        </div>

        {result !== null && (
          <section className="mb-6 rounded-[var(--radius-card)] border border-brand/30 bg-brand-soft/50 p-5" role="status">
            <p className="font-semibold">
              Đã tạo {result.invoiceCount} hóa đơn {formatMonthLong(result.period)}, tổng {formatVnd(result.totalAmount)}
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              File PDF đang được tạo và gửi thông báo cho từng người thuê; nếu PDF chưa mở được, đợi vài giây rồi bấm lại.
            </p>
            <ul className="mt-4 divide-y divide-brand/15">
              {result.invoices.map((invoice) => (
                <li key={invoice.id} className="flex flex-wrap items-center gap-4 py-2 text-sm">
                  <span className="w-24 font-medium">Phòng {invoice.roomCode}</span>
                  <span className="flex-1 text-ink-soft">{invoice.code}</span>
                  <span className="tabular font-semibold">{formatVnd(invoice.totalAmount)}</span>
                  <button
                    type="button"
                    onClick={() => void openPdf(invoice.id, setPdfMessage)}
                    className="flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 font-medium hover:border-ink"
                  >
                    <FileText className="size-4" aria-hidden />
                    Xem PDF
                  </button>
                </li>
              ))}
            </ul>
            {pdfMessage !== null && <p className="mt-3 text-sm text-danger">{pdfMessage}</p>}
          </section>
        )}

        {loadError !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{loadError}</p>}
        {rows === null && loadError === null && houseId !== null && (
          <div className="h-48 animate-pulse rounded-[var(--radius-card)] bg-surface" />
        )}

        {rows !== null && rows.length === 0 && (
          <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
            <Gauge className="size-6 text-ink-faint" aria-hidden />
            <p className="font-medium">Dãy trọ chưa có hợp đồng đang hiệu lực</p>
            <p className="text-sm text-ink-soft">Chỉ phòng có hợp đồng đang hiệu lực mới cần chốt số và lập hóa đơn.</p>
            <Link href="/chu-tro/hop-dong/moi" className="text-sm font-medium text-brand hover:underline">
              Tạo hợp đồng
            </Link>
          </div>
        )}

        {rows !== null && rows.length > 0 && (
          <>
            <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="bg-surface text-left text-ink-soft">
                  <tr>
                    <th className="px-4 py-3 font-medium">Phòng</th>
                    <th className="px-4 py-3 font-medium">Loại</th>
                    <th className="px-4 py-3 text-right font-medium">Chỉ số cũ</th>
                    <th className="px-4 py-3 text-right font-medium">Chỉ số mới</th>
                    <th className="px-4 py-3 text-right font-medium">Tiêu thụ</th>
                    <th className="px-4 py-3 font-medium">
                      <span className="sr-only">Thay đồng hồ</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const rowErrors = serverErrors.get(row.roomId) ?? [];
                    const meterRows: Array<MeterDraft | null> = row.meters.length > 0 ? row.meters : [null];
                    const span = Math.max(1, row.meters.length);
                    return (
                      <Fragment key={row.roomId}>
                        {meterRows.map((meter, index) => {
                          const util = meter !== null ? UTILITIES.find((item) => item.type === meter.utilityType) : undefined;
                          const entry = meter !== null ? (entries[key(row.roomId, meter.utilityType)] ?? emptyEntry) : emptyEntry;
                          const evaluation = meter !== null ? evaluate(meter.oldIndex, entry) : null;
                          const invalid = evaluation !== null && 'error' in evaluation;
                          const locked = row.invoiceIssued || (meter !== null && meter.closedNewIndex !== null);
                          return (
                            <tr key={index} className={`${index === 0 ? 'border-t border-line' : ''} ${row.invoiceIssued ? 'bg-surface/50 text-ink-soft' : ''}`}>
                              {index === 0 && (
                                <td rowSpan={span} className="px-4 py-3 align-top">
                                  <span className="font-semibold text-ink">{row.roomCode}</span>
                                  <span className="block text-xs text-ink-soft">
                                    {row.tenantName}, {row.occupantCount} người
                                  </span>
                                  {row.invoiceIssued && <span className="mt-1 block text-xs font-medium text-brand">Đã có hóa đơn kỳ này</span>}
                                  {rowErrors.map((message) => (
                                    <span key={message} className="mt-1 block text-xs text-danger">
                                      {message}
                                    </span>
                                  ))}
                                </td>
                              )}
                              {meter === null || util === undefined ? (
                                <td colSpan={5} className="px-4 py-3 text-ink-soft">
                                  Không có đồng hồ tính tiền; hóa đơn gồm tiền phòng và phí cố định.
                                </td>
                              ) : (
                                <>
                                  <td className="px-4 py-3">{util.label}</td>
                                  <td className="tabular px-4 py-3 text-right">{meter.oldIndex}</td>
                                  <td className="px-4 py-2 text-right">
                                    {locked && meter.closedNewIndex !== null ? (
                                      <span className="tabular">{meter.closedNewIndex}</span>
                                    ) : (
                                      <div className="flex flex-col items-end gap-1">
                                        <input
                                          inputMode="numeric"
                                          aria-label={`Chỉ số ${util.label.toLowerCase()} mới phòng ${row.roomCode}`}
                                          value={entry.newIndex}
                                          disabled={row.invoiceIssued}
                                          onChange={(event) =>
                                            updateEntry(row.roomId, meter.utilityType, { newIndex: event.target.value.replace(/\D/g, '') })
                                          }
                                          className={inputClass(invalid)}
                                        />
                                        {entry.replaced && (
                                          <input
                                            inputMode="numeric"
                                            aria-label="Chỉ số cuối của đồng hồ cũ"
                                            placeholder="Số cuối đh cũ"
                                            value={entry.replacedFinalIndex}
                                            onChange={(event) =>
                                              updateEntry(row.roomId, meter.utilityType, {
                                                replacedFinalIndex: event.target.value.replace(/\D/g, ''),
                                              })
                                            }
                                            className={inputClass(invalid)}
                                          />
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="tabular px-4 py-3 text-right">
                                    {evaluation === null ? (
                                      <span className="text-ink-faint">—</span>
                                    ) : 'error' in evaluation ? (
                                      <span className="text-xs text-danger">{evaluation.error}</span>
                                    ) : (
                                      <span className="font-medium">
                                        {evaluation.consumption} {util.unit}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-3">
                                    {!locked && (
                                      <label className="flex items-center gap-2 text-xs text-ink-soft">
                                        <input
                                          type="checkbox"
                                          checked={entry.replaced}
                                          onChange={(event) => updateEntry(row.roomId, meter.utilityType, { replaced: event.target.checked })}
                                          className="size-3.5 accent-[var(--color-brand)]"
                                        />
                                        Thay đồng hồ
                                      </label>
                                    )}
                                  </td>
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="sticky bottom-0 -mx-5 mt-6 flex flex-wrap items-center justify-end gap-4 border-t border-line bg-white/95 px-5 py-4 backdrop-blur sm:-mx-8 sm:px-8">
              <p className="mr-auto text-sm text-ink-soft">
                {formError !== null ? (
                  <span className="text-danger">{formError}</span>
                ) : openRows.length === 0 ? (
                  `Tất cả phòng đã có hóa đơn ${formatMonthLong(period)}.`
                ) : (
                  `${readyRows.length}/${openRows.length} phòng đã nhập đủ, sẽ tạo ${readyRows.length} hóa đơn. Phòng chưa nhập sẽ bỏ qua, chốt sau được.`
                )}
              </p>
              <button
                type="button"
                disabled={submitting || readyRows.length === 0 || hasInvalid}
                onClick={() => void submit()}
                className="h-11 rounded-full bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line disabled:text-ink-faint"
              >
                {submitting ? 'Đang chốt…' : `Chốt số và tạo ${readyRows.length} hóa đơn`}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
