'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILE_URL } from '@/lib/map-tiles';
import { useMapMountKey } from '@/lib/use-map-mount-key';
import type { GeoPoint } from '@/lib/types';

export interface LocationPickerProps {
  value: GeoPoint | null;
  onChange: (point: GeoPoint) => void;
  /** Incremented by the parent after an address lookup, to fly the map to the new point. */
  focusKey: number;
}

const DEFAULT_CENTER: GeoPoint = { lat: 10.7769, lng: 106.7009 }; // HCMC centre

const pinIcon = L.divIcon({
  className: 'price-pin-icon',
  html: '<div class="location-pin"></div>',
  iconSize: [0, 0],
});

function ClickToPlace({ onChange }: { onChange: (point: GeoPoint) => void }) {
  useMapEvents({
    click: (event) => onChange({ lat: event.latlng.lat, lng: event.latlng.lng }),
  });
  return null;
}

function FlyTo({ value, focusKey }: { value: GeoPoint | null; focusKey: number }) {
  const map = useMap();
  useEffect(() => {
    if (value !== null && focusKey > 0) {
      map.flyTo([value.lat, value.lng], 17, { duration: 0.6 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to explicit address lookups
  }, [focusKey, map]);
  return null;
}

export default function LocationPicker({ value, onChange, focusKey }: LocationPickerProps) {
  const markerRef = useRef<L.Marker>(null);
  const eventHandlers = useMemo(
    () => ({
      dragend: () => {
        const position = markerRef.current?.getLatLng();
        if (position !== undefined) {
          onChange({ lat: position.lat, lng: position.lng });
        }
      },
    }),
    [onChange],
  );
  const center = value ?? DEFAULT_CENTER;

  const mountKey = useMapMountKey();
  if (mountKey === null) {
    return <div className="size-full bg-surface" />;
  }

  return (
    <MapContainer key={mountKey} center={[center.lat, center.lng]} zoom={value !== null ? 17 : 12} scrollWheelZoom className="size-full">
      <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} maxZoom={TILE_MAX_ZOOM} className="muted-tiles" />
      <ClickToPlace onChange={onChange} />
      <FlyTo value={value} focusKey={focusKey} />
      {value !== null && (
        <Marker
          ref={markerRef}
          position={[value.lat, value.lng]}
          icon={pinIcon}
          draggable
          eventHandlers={eventHandlers}
          title="Kéo để chỉnh vị trí"
        />
      )}
    </MapContainer>
  );
}
