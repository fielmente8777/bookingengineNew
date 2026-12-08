/**
 * Calendar dates as "YYYY-MM-DD" strings in the property's time zone.
 *
 * A stay is a list of nights; the check-out date is never charged. All maths runs on
 * UTC midnights so a night never moves because of the browser's own time zone.
 */
import type { ISODate } from "../types/engine.ts";

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== "string") return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const d = toUTC(value);
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() + 1 === Number(m[2]) && d.getUTCDate() === Number(m[3]);
}

function toUTC(iso: ISODate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fromUTC(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

/** Today's date where the property is, e.g. "Asia/Kolkata". */
export function todayIn(timeZone: string, now: Date = new Date()): ISODate {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(iso: ISODate, days: number): ISODate {
  return fromUTC(new Date(toUTC(iso).getTime() + days * DAY_MS));
}

/** Nights between check-in and check-out. */
export function nightsBetween(checkIn: ISODate, checkOut: ISODate): number {
  return Math.round((toUTC(checkOut).getTime() - toUTC(checkIn).getTime()) / DAY_MS);
}

/** The charged nights of a stay: check-in up to, not including, check-out. */
export function stayNights(checkIn: ISODate, checkOut: ISODate): ISODate[] {
  const n = nightsBetween(checkIn, checkOut);
  return Array.from({ length: Math.max(0, n) }, (_, i) => addDays(checkIn, i));
}

export function compareISO(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function weekday(iso: ISODate): string {
  return WEEKDAYS[toUTC(iso).getUTCDay()];
}

/** "10 Dec 2026" */
export function formatDate(iso: ISODate): string {
  const d = toUTC(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Thu, 10 Dec" */
export function formatDayShort(iso: ISODate): string {
  const d = toUTC(iso);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Thu, 10 Dec 2026" */
export function formatDayLong(iso: ISODate): string {
  return `${formatDayShort(iso)} ${toUTC(iso).getUTCFullYear()}`;
}

/** "10–12 Dec 2026", "28 Dec 2026 – 2 Jan 2027", "30 Nov – 2 Dec 2026" */
export function formatRange(checkIn: ISODate, checkOut: ISODate, withYear = true): string {
  const a = toUTC(checkIn);
  const b = toUTC(checkOut);
  const year = withYear ? ` ${b.getUTCFullYear()}` : "";
  if (a.getUTCFullYear() !== b.getUTCFullYear()) {
    return `${formatDate(checkIn)} – ${formatDate(checkOut)}`;
  }
  if (a.getUTCMonth() === b.getUTCMonth()) {
    return `${a.getUTCDate()}–${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}${year}`;
  }
  return `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} – ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]}${year}`;
}

/** "14:00" → "2:00 PM" */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "8 Dec 2026, 2:00 PM" from an ISO date-time with offset, shown in the property's zone. */
export function formatDeadline(isoDateTime: string, timeZone: string): string {
  const d = new Date(isoDateTime);
  const date = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }).format(d);
  return `${date}, ${time}`;
}

/** " IST" for India; other zones show no label (the hotel's own time is implied). */
export function tzLabel(timeZone: string): string {
  return timeZone === "Asia/Kolkata" || timeZone === "Asia/Calcutta" ? " IST" : "";
}

export function monthLabel(year: number, month0: number): string {
  return `${MONTHS_LONG[month0]} ${year}`;
}

export function monthOf(iso: ISODate): { year: number; month0: number } {
  const d = toUTC(iso);
  return { year: d.getUTCFullYear(), month0: d.getUTCMonth() };
}

export function shiftMonth(year: number, month0: number, by: number): { year: number; month0: number } {
  const total = year * 12 + month0 + by;
  return { year: Math.floor(total / 12), month0: ((total % 12) + 12) % 12 };
}

/**
 * Weeks of a month, Monday first, for a calendar grid. Days outside the month are null.
 */
export function monthGrid(year: number, month0: number): (ISODate | null)[][] {
  const first = new Date(Date.UTC(year, month0, 1));
  const daysInMonth = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const cells: (ISODate | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(fromUTC(new Date(Date.UTC(year, month0, day))));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (ISODate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
