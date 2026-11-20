/** Calendar helpers in Vietnam time (UTC+7, no DST), working on 'YYYY-MM-DD' strings. */
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function todayVN(): string {
  return new Date(Date.now() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

export function currentPeriodVN(): string {
  return todayVN().slice(0, 7);
}

function parse(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function format(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return format(new Date(parse(date).getTime() + days * DAY_MS));
}

/** Same day n months later, clamped to the month's last day (31/01 + 1 month = 28/02). */
export function addMonths(date: string, months: number): string {
  const source = parse(date);
  const targetMonthIndex = source.getUTCMonth() + months;
  const year = source.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
  const month = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return format(new Date(Date.UTC(year, month, Math.min(source.getUTCDate(), lastDay))));
}

/** Contract end date for a term of n months: 20/11/2026 + 12 months = 19/11/2027. */
export function contractEndDate(start: string, months: number): string {
  return addDays(addMonths(start, months), -1);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / DAY_MS);
}

/** '2026-11-20' -> '20/11/2026' */
export function formatDateVi(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}
