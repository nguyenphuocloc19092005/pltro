'use client';

import { BadgeCheck, Check, CircleAlert, Search } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FormError } from '@/components/auth/form-fields';
import { PageHeader } from '@/components/landlord/LandlordShell';
import { ListingStatusBadge, RoomStatusBadge } from '@/components/landlord/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { adminApi, type AdminListing, type AdminListingDetail } from '@/lib/api/admin';
import { ApiError } from '@/lib/api/client';
import type { ListingStatus } from '@/lib/api/properties';
import { AMENITIES } from '@/lib/amenities';
import { formatDateVi } from '@/lib/date-vn';
import { formatVnd, formatVndShort } from '@/lib/format';

const RoomLocationMap = dynamic(() => import('@/components/room/RoomLocationMap'), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-surface" />,
});

const TABS: Array<{ id: ListingStatus | 'ALL'; label: string }> = [
  { id: 'PENDING', label: 'Chờ duyệt' },
  { id: 'APPROVED', label: 'Đang hiển thị' },
  { id: 'REJECTED', label: 'Bị từ chối' },
  { id: 'ALL', label: 'Tất cả' },
];

const REJECT_PRESETS = [
  'Thiếu ảnh thật của phòng',
  'Địa chỉ hoặc vị trí trên bản đồ không đúng',
  'Giá phòng không hợp lý hoặc ghi sai',
  'Nội dung trùng lặp với tin khác',
];

type Decision = { kind: 'reject' | 'takedown'; listing: AdminListingDetail } | null;

/** Things a moderator should check; each one is derived from data, not typed by the landlord. */
function checklist(listing: AdminListingDetail): Array<{ ok: boolean; label: string }> {
  const prices = listing.rooms.map((room) => room.basePrice);
  const saneRange = prices.every((price) => price >= 500_000 && price <= 50_000_000);
  return [
    { ok: listing.photoCount > 0, label: listing.photoCount > 0 ? `${listing.photoCount} ảnh phòng` : 'Chưa có ảnh phòng nào' },
    { ok: listing.rooms.length > 0, label: `${listing.rooms.length} phòng, ${listing.availableCount} còn trống` },
    { ok: saneRange, label: saneRange ? 'Giá thuê trong khoảng 0,5 đến 50 triệu' : 'Có phòng giá bất thường' },
    {
      ok: listing.description !== null && listing.description.trim().length >= 30,
      label: listing.description !== null && listing.description.trim().length >= 30 ? 'Có mô tả dãy trọ' : 'Mô tả quá ngắn hoặc trống',
    },
    { ok: listing.hasPayoutAccount, label: listing.hasPayoutAccount ? 'Đã có tài khoản nhận tiền' : 'Chưa có tài khoản nhận tiền' },
    { ok: listing.landlord.verified, label: listing.landlord.verified ? 'Chủ trọ đã xác minh' : 'Chủ trọ chưa xác minh' },
  ];
}

function ReasonForm({
  decision,
  onDone,
}: {
  decision: NonNullable<Decision>;
  onDone: (updated: AdminListingDetail) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isTakedown = decision.kind === 'takedown';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setError('Lý do cần ít nhất 5 ký tự để chủ trọ biết cần sửa gì.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const updated = isTakedown
        ? await adminApi.takedown(decision.listing.id, reason.trim())
        : await adminApi.reject(decision.listing.id, reason.trim());
      onDone(updated);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Thao tác không thành công');
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FormError message={error} />
      <p className="text-sm text-ink-soft">
        {isTakedown
          ? `Gỡ "${decision.listing.name}" khỏi trang tìm phòng. Chủ trọ phải sửa và gửi duyệt lại.`
          : `Từ chối "${decision.listing.name}". Chủ trọ nhận được lý do và có thể gửi lại.`}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {REJECT_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setReason(preset)}
            className="rounded-full border border-line px-3 py-1 text-xs hover:border-ink"
          >
            {preset}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="listing-reason" className="mb-1.5 block text-sm font-medium">
          Lý do
        </label>
        <textarea
          id="listing-reason"
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="w-full resize-none rounded-lg border border-line px-3.5 py-2.5 text-sm outline-none hover:border-ink-faint focus:border-ink"
        />
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="h-11 w-full rounded-full bg-danger text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
      >
        {submitting ? 'Đang gửi…' : isTakedown ? 'Gỡ tin' : 'Từ chối tin'}
      </button>
    </form>
  );
}

function ListingDetailPanel({
  listing,
  busy,
  onApprove,
  onDecide,
}: {
  listing: AdminListingDetail;
  busy: boolean;
  onApprove: () => void;
  onDecide: (kind: 'reject' | 'takedown') => void;
}) {
  const photos = listing.rooms.flatMap((room) => room.imageUrls.map((url) => ({ url, code: room.code })));

  return (
    <article className="rounded-[var(--radius-card)] border border-line">
      <header className="border-b border-line p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{listing.name}</h2>
            <p className="text-sm text-ink-soft">{listing.address}</p>
          </div>
          <ListingStatusBadge status={listing.listingStatus} />
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm">
          <span className="font-medium">{listing.landlord.fullName}</span>
          {listing.landlord.verified && <BadgeCheck className="size-4 text-brand" aria-label="Đã xác minh" />}
          <span className="text-ink-soft">
            {listing.landlord.email}
            {listing.landlord.phone !== null ? `, ${listing.landlord.phone}` : ''}
          </span>
          {!listing.landlord.isActive && <span className="text-xs font-medium text-danger">Tài khoản đang bị khóa</span>}
        </p>
        {listing.rejectReason !== null && listing.listingStatus === 'REJECTED' && (
          <p className="mt-2 text-sm text-danger">Lý do lần trước: {listing.rejectReason}</p>
        )}
      </header>

      <div className="space-y-6 p-5">
        <ul className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {checklist(listing).map((item) => (
            <li key={item.label} className="flex items-center gap-2">
              {item.ok ? (
                <Check className="size-4 shrink-0 text-brand" aria-hidden />
              ) : (
                <CircleAlert className="size-4 shrink-0 text-[#b07a00]" aria-hidden />
              )}
              <span className={item.ok ? '' : 'text-[#8a5d00]'}>{item.label}</span>
            </li>
          ))}
        </ul>

        {photos.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">Ảnh</h3>
            <ul className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((photo) => (
                <li key={photo.url} className="shrink-0">
                  <a href={photo.url} target="_blank" rel="noopener noreferrer" className="block h-24 w-32 overflow-hidden rounded-lg ring-1 ring-line hover:ring-ink">
                    {/* eslint-disable-next-line @next/next/no-img-element -- remote listing photos */}
                    <img src={photo.url} alt={`Ảnh phòng ${photo.code}`} className="size-full object-cover" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {listing.description !== null && listing.description.trim() !== '' && (
          <section>
            <h3 className="mb-1 text-sm font-semibold">Mô tả</h3>
            <p className="whitespace-pre-line text-sm text-ink-soft">{listing.description}</p>
          </section>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold">Phòng</h3>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-surface text-left text-ink-soft">
                <tr>
                  <th className="px-3 py-2 font-medium">Phòng</th>
                  <th className="px-3 py-2 font-medium">Diện tích</th>
                  <th className="px-3 py-2 text-right font-medium">Giá</th>
                  <th className="px-3 py-2 font-medium">Tiện ích</th>
                  <th className="px-3 py-2 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {listing.rooms.map((room) => (
                  <tr key={room.id}>
                    <td className="px-3 py-2 font-medium">{room.code}</td>
                    <td className="tabular px-3 py-2">{room.areaM2} m²</td>
                    <td className="tabular px-3 py-2 text-right">{formatVnd(room.basePrice)}</td>
                    <td className="px-3 py-2 text-xs text-ink-soft">
                      {room.amenities.map((amenity) => AMENITIES[amenity].label).join(', ') || 'Không có'}
                    </td>
                    <td className="px-3 py-2">
                      <RoomStatusBadge status={room.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {listing.fees.length > 0 && (
          <section>
            <h3 className="mb-1 text-sm font-semibold">Phí dịch vụ</h3>
            <p className="text-sm text-ink-soft">
              {listing.fees.map((fee) => `${fee.name} ${formatVnd(fee.unitPrice)}/${fee.unit}`).join(', ')}
            </p>
          </section>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold">Vị trí đã ghim</h3>
          <div className="h-56 overflow-hidden rounded-xl border border-line">
            <RoomLocationMap lat={listing.latitude} lng={listing.longitude} price={listing.minPrice ?? 0} />
          </div>
        </section>
      </div>

      {(listing.listingStatus === 'PENDING' || listing.listingStatus === 'APPROVED' || listing.listingStatus === 'HIDDEN') && (
        <footer className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-line bg-white p-4">
          {listing.listingStatus === 'PENDING' ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => onDecide('reject')}
                className="rounded-full px-4 py-2 text-sm font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
              >
                Từ chối
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onApprove}
                className="flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                <Check className="size-4" aria-hidden />
                {busy ? 'Đang duyệt…' : 'Duyệt tin'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onDecide('takedown')}
              className="rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-danger hover:text-danger"
            >
              Gỡ tin
            </button>
          )}
        </footer>
      )}
    </article>
  );
}

export function ListingReview() {
  const [tab, setTab] = useState<ListingStatus | 'ALL'>('PENDING');
  const [keyword, setKeyword] = useState('');
  const [items, setItems] = useState<AdminListing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AdminListingDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<Decision>(null);

  const load = useCallback(() => {
    setError(null);
    adminApi
      .listings({ status: tab === 'ALL' ? undefined : tab, q: keyword.trim() })
      .then((list) => {
        setItems(list);
        setSelectedId((current) => (current !== null && list.some((item) => item.id === current) ? current : (list[0]?.id ?? null)));
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được tin đăng'));
  }, [tab, keyword]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setDetailError(null);
    adminApi
      .listing(selectedId)
      .then((result) => {
        if (!cancelled) setDetail(result);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setDetailError(caught instanceof ApiError ? caught.message : 'Không tải được chi tiết');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const afterDecision = (updated: AdminListingDetail, message: string): void => {
    setNotice(message);
    setDetail(updated);
    load();
  };

  const approve = async (): Promise<void> => {
    if (detail === null) return;
    setBusy(true);
    try {
      afterDecision(await adminApi.approve(detail.id), `Đã duyệt "${detail.name}". Các phòng trống đã lên trang tìm phòng.`);
    } catch (caught) {
      setNotice(caught instanceof ApiError ? caught.message : 'Duyệt không thành công');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Duyệt tin đăng" description="Kiểm tra dãy trọ trước khi hiển thị cho người thuê." />
      <div className="px-5 py-6 sm:px-8">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Trạng thái tin" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => {
                  setTab(item.id);
                  setSelectedId(null);
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  tab === item.id ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="relative flex min-w-64 flex-1 items-center sm:max-w-sm">
            <span className="sr-only">Tìm tin đăng</span>
            <Search className="pointer-events-none absolute left-3.5 size-4 text-ink-faint" aria-hidden />
            <input
              type="search"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tên dãy trọ, địa chỉ, chủ trọ"
              className="h-10 w-full rounded-full border border-line pl-10 pr-4 text-sm outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-ink"
            />
          </label>
        </div>

        {notice !== null && <p className="mb-4 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">{notice}</p>}
        {error !== null && <p className="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

        <div className="grid gap-5 xl:grid-cols-[minmax(300px,380px)_1fr]">
          <div>
            {items === null && error === null && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-surface" />}
            {items !== null && items.length === 0 && (
              <p className="rounded-[var(--radius-card)] border border-dashed border-line p-6 text-sm text-ink-soft">
                {tab === 'PENDING' ? 'Không có tin nào chờ duyệt.' : 'Không có tin đăng nào.'}
              </p>
            )}
            {items !== null && items.length > 0 && (
              <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line">
                {items.map((item) => {
                  const selected = item.id === selectedId;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        aria-current={selected ? 'true' : undefined}
                        className={`block w-full px-4 py-3 text-left transition-colors ${selected ? 'bg-brand-soft' : 'hover:bg-surface'}`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium">{item.name}</span>
                          {tab === 'ALL' && <ListingStatusBadge status={item.listingStatus} />}
                        </span>
                        <span className="mt-0.5 block truncate text-sm text-ink-soft">{item.landlord.fullName}</span>
                        <span className="mt-0.5 block text-xs text-ink-faint">
                          {item.roomCount} phòng
                          {item.minPrice !== null ? `, ${formatVndShort(item.minPrice)}–${formatVndShort(item.maxPrice ?? item.minPrice)}` : ''}
                          {`, cập nhật ${formatDateVi(item.updatedAt.slice(0, 10))}`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="min-w-0">
            {detailError !== null && <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{detailError}</p>}
            {selectedId !== null && detail === null && detailError === null && (
              <div className="h-96 animate-pulse rounded-[var(--radius-card)] bg-surface" />
            )}
            {detail !== null && (
              <ListingDetailPanel
                listing={detail}
                busy={busy}
                onApprove={() => void approve()}
                onDecide={(kind) => setDecision({ kind, listing: detail })}
              />
            )}
          </div>
        </div>
      </div>

      <Modal
        open={decision !== null}
        title={decision?.kind === 'takedown' ? 'Gỡ tin đăng' : 'Từ chối tin đăng'}
        onClose={() => setDecision(null)}
      >
        {decision !== null && (
          <ReasonForm
            key={`${decision.listing.id}-${decision.kind}`}
            decision={decision}
            onDone={(updated) => {
              const message = decision.kind === 'takedown' ? `Đã gỡ "${updated.name}".` : `Đã từ chối "${updated.name}" và gửi lý do.`;
              setDecision(null);
              afterDecision(updated, message);
            }}
          />
        )}
      </Modal>
    </>
  );
}
