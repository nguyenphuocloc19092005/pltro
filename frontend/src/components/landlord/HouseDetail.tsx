'use client';

import { ArrowLeft, Eye, EyeOff, MapPin, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { landlordApi, type BoardingHouseDetail, type BoardingHouseInput } from '@/lib/api/properties';
import { BoardingHouseForm } from './BoardingHouseForm';
import { PageHeader } from './LandlordShell';
import { RoomsPanel } from './RoomsPanel';
import { ServiceFeesPanel } from './ServiceFeesPanel';
import { ListingStatusBadge } from './StatusBadge';

type Tab = 'rooms' | 'fees' | 'info';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'rooms', label: 'Phòng' },
  { id: 'fees', label: 'Bảng giá dịch vụ' },
  { id: 'info', label: 'Thông tin dãy trọ' },
];

export function HouseDetail({ houseId }: { houseId: number }) {
  const router = useRouter();
  const [detail, setDetail] = useState<BoardingHouseDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('rooms');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    landlordApi
      .getHouse(houseId)
      .then(setDetail)
      .catch((caught: unknown) => setLoadError(caught instanceof ApiError ? caught.message : 'Không tải được dãy trọ'));
  }, [houseId]);

  if (loadError !== null) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <p className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{loadError}</p>
        <Link href="/chu-tro/day-tro" className="mt-4 inline-block text-sm font-medium text-brand hover:underline">
          Về danh sách dãy trọ
        </Link>
      </div>
    );
  }
  if (detail === null) {
    return <div className="m-8 h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" aria-label="Đang tải" />;
  }

  const { house } = detail;

  const runListingAction = async (action: 'submit' | 'hide'): Promise<void> => {
    setBusy(true);
    setNotice(null);
    try {
      const updated = action === 'submit' ? await landlordApi.submitListing(house.id) : await landlordApi.hideListing(house.id);
      setDetail({ ...detail, house: updated });
      setNotice({
        tone: 'ok',
        text:
          action === 'hide'
            ? 'Đã ẩn tin. Phòng không còn hiện trên trang tìm phòng.'
            : updated.listingStatus === 'APPROVED'
              ? 'Tin đã hiển thị trên trang tìm phòng.'
              : 'Đã gửi tin, đang chờ quản trị viên duyệt.',
      });
    } catch (caught) {
      setNotice({ tone: 'error', text: caught instanceof ApiError ? caught.message : 'Thao tác không thành công' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!window.confirm(`Xóa dãy trọ "${house.name}" và toàn bộ phòng? Thao tác này không hoàn tác được.`)) {
      return;
    }
    try {
      await landlordApi.deleteHouse(house.id);
      router.replace('/chu-tro/day-tro');
    } catch (caught) {
      setNotice({ tone: 'error', text: caught instanceof ApiError ? caught.message : 'Xóa không thành công' });
    }
  };

  const handleSaveInfo = async (input: BoardingHouseInput): Promise<void> => {
    const updated = await landlordApi.updateHouse(house.id, input);
    setDetail({ ...detail, house: updated });
    setNotice({ tone: 'ok', text: 'Đã lưu thông tin dãy trọ.' });
  };

  const canSubmit = house.listingStatus === 'DRAFT' || house.listingStatus === 'REJECTED' || house.listingStatus === 'HIDDEN';
  const canHide = house.listingStatus === 'APPROVED' || house.listingStatus === 'PENDING';

  return (
    <>
      <PageHeader
        back={
          <Link
            href="/chu-tro/day-tro"
            className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Dãy trọ & phòng
          </Link>
        }
        title={house.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ListingStatusBadge status={house.listingStatus} />
            <span className="flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden />
              {house.addressLine}, {house.wardName}, {house.provinceName}
            </span>
          </span>
        }
        actions={
          <>
            {canSubmit && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runListingAction('submit')}
                className="flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover disabled:bg-line"
              >
                {house.listingStatus === 'HIDDEN' ? <Eye className="size-4" aria-hidden /> : <Send className="size-4" aria-hidden />}
                {house.listingStatus === 'HIDDEN' ? 'Hiện lại tin' : 'Đăng tin cho thuê'}
              </button>
            )}
            {canHide && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runListingAction('hide')}
                className="flex h-10 items-center gap-2 rounded-full border border-line px-5 text-sm font-medium hover:border-ink"
              >
                <EyeOff className="size-4" aria-hidden />
                Ẩn tin
              </button>
            )}
          </>
        }
      />

      <div className="px-5 py-6 sm:px-8">
        {notice !== null && (
          <p
            role="status"
            className={`mb-5 rounded-lg px-4 py-3 text-sm ${notice.tone === 'ok' ? 'bg-brand-soft text-brand' : 'bg-danger-soft text-danger'}`}
          >
            {notice.text}
          </p>
        )}
        {house.listingStatus === 'REJECTED' && house.rejectReason !== null && (
          <p className="mb-5 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
            Tin bị từ chối: {house.rejectReason}. Sửa lại rồi bấm “Đăng tin cho thuê”.
          </p>
        )}

        <div role="tablist" aria-label="Quản lý dãy trọ" className="mb-6 flex gap-1 border-b border-line">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === item.id ? 'border-ink text-ink' : 'border-transparent text-ink-soft hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'rooms' && (
          <RoomsPanel houseId={house.id} rooms={detail.rooms} onChanged={(rooms) => setDetail({ ...detail, rooms })} />
        )}
        {tab === 'fees' && (
          <ServiceFeesPanel
            houseId={house.id}
            fees={detail.serviceFees}
            onChanged={(serviceFees) => setDetail({ ...detail, serviceFees })}
          />
        )}
        {tab === 'info' && (
          <>
            <BoardingHouseForm key={house.id} initial={house} submitLabel="Lưu thay đổi" onSubmit={handleSaveInfo} />
            <div className="mt-10 max-w-5xl rounded-[var(--radius-card)] border border-danger/30 p-5">
              <p className="font-semibold">Xóa dãy trọ</p>
              <p className="mt-1 text-sm text-ink-soft">Chỉ xóa được khi không còn phòng nào đang thuê hoặc đã cọc.</p>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="mt-4 flex h-10 items-center gap-2 rounded-full border border-danger px-5 text-sm font-medium text-danger hover:bg-danger-soft"
              >
                <Trash2 className="size-4" aria-hidden />
                Xóa dãy trọ
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
