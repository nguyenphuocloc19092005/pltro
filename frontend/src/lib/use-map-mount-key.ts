'use client';

import { useEffect, useState } from 'react';

/**
 * Next 16 keeps visited routes alive inside React <Activity>: when you leave a page its effects are
 * cleaned up (react-leaflet calls map.remove()) but the component state survives, and coming back
 * re-runs the layer effects against the destroyed map -> "Cannot read properties of undefined
 * (reading 'appendChild')". Rendering the map only while effects are mounted, under a fresh key,
 * guarantees a brand-new Leaflet instance every time the page becomes visible again.
 */
export function useMapMountKey(): number | null {
  const [mountKey, setMountKey] = useState<number | null>(null);

  useEffect(() => {
    setMountKey((current) => (current ?? 0) + 1);
    return () => setMountKey(null);
  }, []);

  return mountKey;
}
