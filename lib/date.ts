import { siteInfo } from "site.config";

/** Time zone that timezone-less strings in content are written in. */
export const SITE_TIME_ZONE = siteInfo.timeZone ?? "Asia/Shanghai";

const NAIVE_DATE =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?$/;
const HAS_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/i;
const INVALID = -1;

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

/** An explicit zone makes SSG and the first client render deterministic. */
export function getDateParts(d: Date, timeZone?: string) {
  const key = timeZone ?? "local";
  let formatter = dateFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    dateFormatters.set(key, formatter);
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(d).map((p) => [p.type, p.value]),
  );
  // Some engines print midnight as "24" even with h23.
  if (parts.hour === "24") parts.hour = "00";
  return parts;
}

/** UTC offset of `timeZone` at instant `utcMs`, in ms (east positive). */
function zoneOffset(utcMs: number, timeZone: string): number {
  const p = getDateParts(new Date(utcMs), timeZone);
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return wall - Math.floor(utcMs / 60_000) * 60_000;
}

/**
 * Parse a content date.
 * - Strings with Z / ±hh:mm are absolute instants.
 * - "2026-01-06", "2026-01-06 05:24", "2026-01-06 05:24:47" are wall-clock
 *   times in `timeZone` (the site zone by default), independent of the
 *   machine running the code. DST is handled by re-checking the offset.
 * Returns `new Date(-1)` for anything else.
 */
export function parseDate(
  input: string | Date,
  timeZone: string = SITE_TIME_ZONE,
): Date {
  if (input instanceof Date) return input;
  const str = input.trim();

  const m = NAIVE_DATE.exec(str);
  if (m) {
    const [y, mo, d, h, mi, s] = m.slice(1, 7).map((v) => Number(v ?? 0));
    const ms = Number((m[7] ?? "0").padEnd(3, "0"));
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h <= 23 && mi <= 59 && s <= 59) {
      const wall = Date.UTC(y, mo - 1, d, h, mi, s, ms);
      const guess = wall - zoneOffset(wall, timeZone);
      return new Date(wall - zoneOffset(guess, timeZone));
    }
  } else if (HAS_ZONE.test(str)) {
    const date = new Date(str);
    if (!isNaN(date.getTime())) return date;
  }

  console.error(`[date.ts] unable to parse date string "${str}"`);
  return new Date(INVALID);
}

export function isValidDate(d: Date) {
  return d.getTime() !== INVALID && !isNaN(d.getTime());
}

export function dateToYMDHM(d: Date, timeZone?: string): string {
  const p = getDateParts(d, timeZone);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}
