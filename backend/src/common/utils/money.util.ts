const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

/** 3500000 -> '3.500.000 ₫' */
export function formatVnd(amount: number): string {
  return `${VND_FORMATTER.format(amount)} ₫`;
}

/** Rounds to the nearest whole VND (VND has no fractional unit). */
export function roundVnd(amount: number): number {
  return Math.round(amount);
}
