'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo } from 'react';
import { AttributionControl, MapContainer, Marker, TileLayer, Tooltip, useMap, ZoomControl } from 'react-leaflet';
import type { RoomWithDistance } from '@/lib/filter-rooms';
import { formatVnd, formatVndShort } from '@/lib/format';
import { TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILE_URL } from '@/lib/map-tiles';
import { useMapMountKey } from '@/lib/use-map-mount-key';
import type { GeoPoint } from '@/lib/types';

export interface RoomMapProps {
  rooms: RoomWithDistance[];
  reference: GeoPoint & { label: string };
  hoveredRoomId: number | null;
  selectedHouseId: number | null;
  onSelectHouse: (houseId: number) => void;
}

/** Rooms of the same house share coordinates, so the map shows one pin per house with its lowest price. */
interface HouseGroup {
  houseId: number;
  houseName: string;
  lat: number;
  lng: number;
  minPrice: number;
  roomIds: number[];
}

type PinState = 'default' | 'active' | 'selected';

function groupByHouse(rooms: RoomWithDistance[]): HouseGroup[] {
  const groups = new Map<number, HouseGroup>();
  for (const room of rooms) {
    const existing = groups.get(room.houseId);
    if (existing === undefined) {
      groups.set(room.houseId, {
        houseId: room.houseId,
        houseName: room.houseName,
        lat: room.lat,
        lng: room.lng,
        minPrice: room.price,
        roomIds: [room.id],
      });
    } else {
      existing.minPrice = Math.min(existing.minPrice, room.price);
      existing.roomIds.push(room.id);
    }
  }
  return [...groups.values()];
}

function priceIcon(group: HouseGroup, state: PinState): L.DivIcon {
  const extra = group.roomIds.length > 1 ? `<span class="price-pin__count">+${group.roomIds.length - 1}</span>` : '';
  const modifier = state === 'default' ? '' : ` price-pin--${state}`;
  return L.divIcon({
    className: 'price-pin-icon',
    html: `<div class="price-pin${modifier}">${formatVndShort(group.minPrice)}${extra}</div>`,
    iconSize: [0, 0],
  });
}

const referenceIcon = L.divIcon({ className: 'price-pin-icon', html: '<div class="reference-pin"></div>', iconSize: [0, 0] });

/** Re-fits the viewport whenever the set of visible houses changes. */
function FitToGroups({ groups, reference }: { groups: HouseGroup[]; reference: GeoPoint }) {
  const map = useMap();
  const key = groups.map((group) => group.houseId).join(',');

  useEffect(() => {
    if (groups.length === 0) {
      map.setView([reference.lat, reference.lng], 14);
      return;
    }
    const bounds = L.latLngBounds(groups.map((group) => [group.lat, group.lng] as [number, number]));
    bounds.extend([reference.lat, reference.lng]);
    map.fitBounds(bounds, { padding: [56, 56], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only refit when the visible houses change
  }, [key, map]);

  return null;
}

export default function RoomMap({ rooms, reference, hoveredRoomId, selectedHouseId, onSelectHouse }: RoomMapProps) {
  const groups = useMemo(() => groupByHouse(rooms), [rooms]);

  const mountKey = useMapMountKey();
  if (mountKey === null) {
    return <div className="size-full bg-surface" />;
  }

  return (
    <MapContainer
      key={mountKey}
      center={[reference.lat, reference.lng]}
      zoom={14}
      zoomControl={false}
      attributionControl={false}
      scrollWheelZoom
      className="size-full"
    >
      <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} maxZoom={TILE_MAX_ZOOM} className="muted-tiles" />
      <ZoomControl position="topright" />
      <AttributionControl position="bottomleft" prefix={false} />
      <FitToGroups groups={groups} reference={reference} />

      <Marker position={[reference.lat, reference.lng]} icon={referenceIcon} keyboard={false} interactive={false}>
        <Tooltip permanent direction="bottom" offset={[0, 10]}>
          {reference.label}
        </Tooltip>
      </Marker>

      {groups.map((group) => {
        const state: PinState =
          group.houseId === selectedHouseId
            ? 'selected'
            : hoveredRoomId !== null && group.roomIds.includes(hoveredRoomId)
              ? 'active'
              : 'default';
        return (
          <Marker
            key={group.houseId}
            position={[group.lat, group.lng]}
            icon={priceIcon(group, state)}
            zIndexOffset={state === 'default' ? 0 : 1000}
            title={`${group.houseName}: từ ${formatVnd(group.minPrice)}, ${group.roomIds.length} phòng`}
            eventHandlers={{ click: () => onSelectHouse(group.houseId) }}
          />
        );
      })}
    </MapContainer>
  );
}
