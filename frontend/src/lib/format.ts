const vndFormatter = new Intl.NumberFormat('vi-VN');

/** 2800000 -> '2.800.000 ₫' */
export function formatVnd(amount: number): string {
  return `${vndFormatter.format(amount)} ₫`;
}

/** 2800000 -> '2,8 tr' ; 950000 -> '950k' (map price pins, chart axes) */
export function formatVndShort(amount: number): string {
  if (amount === 0) {
    return '0';
  }
  if (amount >= 1_000_000_000) {
    return `${trimDecimal(amount / 1_000_000_000)} tỷ`;
  }
  if (amount >= 1_000_000) {
    return `${trimDecimal(amount / 1_000_000)} tr`;
  }
  return `${Math.round(amount / 1000)}k`;
}

function trimDecimal(value: number): string {
  return (Math.round(value * 10) / 10).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
}

export function formatPercent(value: number, fractionDigits = 1): string {
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: fractionDigits })}%`;
}

/** '2026-11' -> 'T11' */
export function formatMonthShort(period: string): string {
  return `T${Number(period.slice(5, 7))}`;
}

/** '2026-11' -> 'tháng 11/2026' */
export function formatMonthLong(period: string): string {
  return `tháng ${Number(period.slice(5, 7))}/${period.slice(0, 4)}`;
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`;
}

const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}
