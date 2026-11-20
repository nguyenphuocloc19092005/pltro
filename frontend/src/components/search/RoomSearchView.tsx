'use client';

import { List, Map as MapIcon, SearchX } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '@/lib/api/client';
import { searchRooms } from '@/lib/api/properties';
import { countActiveFilters, DEFAULT_FILTERS, filterRooms } from '@/lib/filter-rooms';
import type { GeoPoint, RoomFilters, RoomListing } from '@/lib/types';
import { FilterBar } from './FilterBar';
import { RoomCard } from './RoomCard';
import { SearchHeader } from './SearchHeader';

// Leaflet touches `window`, so the map is rendered on the client only.
const RoomMap = dynamic(() => import('./RoomMap'), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse rounded-[var(--radius-card)] bg-surface" />,
});

interface RoomSearchViewProps {
  /** Only used when NEXT_PUBLIC_USE_MOCK_ROOMS=true. */
  mockRooms: RoomListing[];
  reference: GeoPoint & { label: string };
}

const USE_MOCK_ROOMS = process.env.NEXT_PUBLIC_USE_MOCK_ROOMS === 'true';

/** Delays fast-changing values (typing in the search box) before hitting the API. */
function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function RoomSearchView({ mockRooms, reference }: RoomSearchViewProps) {
  const [filters, setFilters] = useState<RoomFilters>(DEFAULT_FILTERS);
  const [hoveredRoomId, setHoveredRoomId] = useState<number | null>(null);
  const [selectedHouseId, setSelectedHouseId] = useState<number | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');
  const cardRefs = useRef(new Map<number, HTMLElement>());

  const [remoteRooms, setRemoteRooms] = useState<RoomListing[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const keyword = useDebouncedValue(filters.keyword, 350);
  const { minPrice, maxPrice, minArea, amenities, sort } = filters;

  // Server-side filtering; the same filters are re-applied client-side for instant feedback while typing.
  useEffect(() => {
    if (USE_MOCK_ROOMS) {
      return;
    }
    const controller = new AbortController();
    setLoadError(null);
    searchRooms(
      { keyword, minPrice, maxPrice, minArea, amenities, sort, lat: reference.lat, lng: reference.lng, limit: 100 },
      controller.signal,
    )
      .then((response) => setRemoteRooms(response.items))
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(caught instanceof ApiError ? caught.message : 'Không tải được danh sách phòng');
        }
      });
    return () => controller.abort();
  }, [keyword, minPrice, maxPrice, minArea, amenities, sort, reference, reloadKey]);

  const rooms = useMemo(() => (USE_MOCK_ROOMS ? mockRooms : (remoteRooms ?? [])), [mockRooms, remoteRooms]);
  const isLoading = !USE_MOCK_ROOMS && remoteRooms === null && loadError === null;
  const results = useMemo(() => filterRooms(rooms, filters, reference), [rooms, filters, reference]);
  const hasFilters = countActiveFilters(filters) > 0 || filters.keyword.trim() !== '';
  const houseCount = useMemo(() => new Set(results.map((room) => room.houseId)).size, [results]);

  const updateFilters = useCallback((next: RoomFilters) => {
    setFilters(next);
    setSelectedHouseId(null);
  }, []);

  const handleSelectHouse = useCallback(
    (houseId: number) => {
      setSelectedHouseId(houseId);
      setMobileView('list');
      const firstRoom = results.find((room) => room.houseId === houseId);
      if (firstRoom === undefined) {
        return;
      }
      // Wait one frame so the list is visible again on mobile before scrolling.
      requestAnimationFrame(() => {
        cardRefs.current
          .get(firstRoom.id)
          ?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
      });
    },
    [results],
  );

  const registerCard = useCallback(
    (roomId: number) => (element: HTMLElement | null) => {
      if (element === null) {
        cardRefs.current.delete(roomId);
      } else {
        cardRefs.current.set(roomId, element);
      }
    },
    [],
  );

  return (
    <div className="flex h-dvh flex-col">
      <SearchHeader keyword={filters.keyword} onKeywordChange={(keyword) => updateFilters({ ...filters, keyword })} />

      <div className="flex min-h-0 flex-1">
        {/* List column */}
        <section
          aria-label="Danh sách phòng"
          className={`min-h-0 w-full overflow-y-auto lg:block lg:w-[58%] xl:w-[55%] ${mobileView === 'list' ? 'block' : 'hidden'}`}
        >
          <div className="sticky top-0 z-[1050] border-b border-line bg-white/95 px-4 py-3 backdrop-blur sm:px-6">
            <FilterBar filters={filters} onChange={updateFilters} />
          </div>

          <div className="px-4 pb-28 pt-5 sm:px-6">
            <p className="mb-5 text-sm text-ink-soft" aria-live="polite">
              {isLoading
                ? 'Đang tìm phòng…'
                : results.length > 0
                  ? `${results.length} phòng trống ở ${houseCount} nhà trọ`
                  : 'Không có phòng nào khớp bộ lọc'}
            </p>

            {loadError !== null ? (
              <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-danger/30 bg-danger-soft/40 p-6">
                <p className="text-sm text-danger">{loadError}</p>
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/90"
                >
                  Tải lại
                </button>
              </div>
            ) : isLoading ? (
              <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 2xl:grid-cols-3" aria-hidden>
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="space-y-3">
                    <div className="aspect-[4/3] animate-pulse rounded-[var(--radius-card)] bg-surface" />
                    <div className="h-4 w-3/4 animate-pulse rounded bg-surface" />
                    <div className="h-4 w-1/2 animate-pulse rounded bg-surface" />
                  </div>
                ))}
              </div>
            ) : results.length > 0 ? (
              <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 2xl:grid-cols-3">
                {results.map((room) => (
                  <RoomCard
                    key={room.id}
                    room={room}
                    referenceLabel={reference.label}
                    isSelected={room.houseId === selectedHouseId}
                    onHoverChange={setHoveredRoomId}
                    registerRef={registerCard(room.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
                <SearchX className="size-6 text-ink-faint" aria-hidden />
                <p className="font-medium">
                  {hasFilters ? 'Thử nới khoảng giá hoặc bỏ bớt tiện ích' : 'Chưa có phòng nào được đăng cho thuê'}
                </p>
                {hasFilters && (
                <button
                  type="button"
                  onClick={() => updateFilters({ ...DEFAULT_FILTERS, sort: filters.sort })}
                  className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/90"
                >
                  Xóa toàn bộ bộ lọc
                </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Map column */}
        <section
          aria-label="Bản đồ phòng trọ"
          className={`min-h-0 flex-1 p-0 lg:block lg:p-3 lg:pl-0 ${mobileView === 'map' ? 'block' : 'hidden'}`}
        >
          <div className="relative isolate size-full overflow-hidden lg:rounded-[var(--radius-card)]">
            <RoomMap
              rooms={results}
              reference={reference}
              hoveredRoomId={hoveredRoomId}
              selectedHouseId={selectedHouseId}
              onSelectHouse={handleSelectHouse}
            />
          </div>
        </section>
      </div>

      {/* Mobile list/map switch */}
      <button
        type="button"
        onClick={() => setMobileView((view) => (view === 'list' ? 'map' : 'list'))}
        className="fixed bottom-6 left-1/2 z-[1200] flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-float lg:hidden"
      >
        {mobileView === 'list' ? (
          <>
            Bản đồ <MapIcon className="size-4" aria-hidden />
          </>
        ) : (
          <>
            Danh sách <List className="size-4" aria-hidden />
          </>
        )}
      </button>
    </div>
  );
}
