/**
 * Calendar helpers working on 'YYYY-MM-DD' / 'YYYY-MM' strings in Vietnam time (UTC+7, no DST).
 * All arithmetic is done in UTC to avoid server-timezone side effects.
 */
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const PERIOD_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function todayInVietnam(now: Date = new Date()): string {
  return new Date(now.getTime() + VIETNAM_OFFSET_MS).toISOString().slice(0, 10);
}

export function currentPeriodInVietnam(now: Date = new Date()): string {
  return todayInVietnam(now).slice(0, 7);
}

export function parseIsoDate(value: string): Date {
  const match = DATE_REGEX.exec(value);
  if (match === null) {
    throw new RangeError(`Invalid date (expected YYYY-MM-DD): ${value}`);
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(value: string, days: number): string {
  return formatIsoDate(new Date(parseIsoDate(value).getTime() + days * DAY_MS));
}

/** Inclusive number of days between two dates (same day = 1). */
export function inclusiveDayCount(start: string, end: string): number {
  return Math.round((parseIsoDate(end).getTime() - parseIsoDate(start).getTime()) / DAY_MS) + 1;
}

export interface PeriodBounds {
  start: string;
  end: string;
  daysInMonth: number;
}

export function periodBounds(period: string): PeriodBounds {
  const match = PERIOD_REGEX.exec(period);
  if (match === null) {
    throw new RangeError(`Invalid period (expected YYYY-MM): ${period}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    start: `${match[1]}-${match[2]}-01`,
    end: `${match[1]}-${match[2]}-${String(daysInMonth).padStart(2, '0')}`,
    daysInMonth,
  };
}

/** '2026-11' -> '11/2026' */
export function formatPeriodVi(period: string): string {
  const [year, month] = period.split('-');
  return `${month}/${year}`;
}

/** '2026-11-19' -> '19/11/2026' */
export function formatDateVi(value: string): string {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}
