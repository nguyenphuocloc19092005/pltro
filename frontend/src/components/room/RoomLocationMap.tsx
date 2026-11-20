'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useMemo } from 'react';
import { AttributionControl, MapContainer, Marker, TileLayer, ZoomControl } from 'react-leaflet';
import { formatVndShort } from '@/lib/format';
import { TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILE_URL } from '@/lib/map-tiles';
import { useMapMountKey } from '@/lib/use-map-mount-key';

export interface RoomLocationMapProps {
  lat: number;
  lng: number;
  price: number;
}

/** Static single-pin map for the room page; scroll-zoom is off so the page scrolls normally. */
export default function RoomLocationMap({ lat, lng, price }: RoomLocationMapProps) {
  const icon = useMemo(
    () =>
      L.divIcon({
        className: 'price-pin-icon',
        html: `<div class="price-pin price-pin--selected">${formatVndShort(price)}</div>`,
        iconSize: [0, 0],
      }),
    [price],
  );

  const mountKey = useMapMountKey();
  if (mountKey === null) {
    return <div className="size-full bg-surface" />;
  }

  return (
    <MapContainer
      key={mountKey}
      center={[lat, lng]}
      zoom={16}
      scrollWheelZoom={false}
      zoomControl={false}
      attributionControl={false}
      className="size-full"
    >
      <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={TILE_MAX_ZOOM} className="muted-tiles" />
      <ZoomControl position="topright" />
      <AttributionControl position="bottomleft" prefix={false} />
      <Marker position={[lat, lng]} icon={icon} keyboard={false} />
    </MapContainer>
  );
}
