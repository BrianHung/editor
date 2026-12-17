import type { Filled } from "@editor-components/core";
/**
 * Dates as a date mention keeps them, as ISO 8601: a day on the calendar (`2026-12-10`), which has no
 * time zone and means the same day to every reader; or a time, to the minute, with its offset from
 * UTC (`2026-12-10T15:00-08:00`), which is the same moment to every reader. A range is two of the
 * same kind, the end not before the start.
 */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY = 86_400_000;

/** `date`'s day where it is read, as ISO 8601: `2026-12-10`. */
export function toISODate(date: Date): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The local midnight starting an ISO 8601 day, or null when `iso` isn't one (`2026-02-30`, `+010240-09-01`). */
export function fromISODate(iso: string): Date | null {
  const match = ISO.exec(iso);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const date = new Date(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : null;
}

/** An ISO day as UTC milliseconds, for counting on the calendar: a daylight-saving change is still one day. */
export const utc = (iso: string) => Date.parse(`${iso}T00:00Z`);

/** Whole days from `from` to `to`, two ISO days. */
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY);

/**
 * `days` after `iso`, or null past what an ISO day holds. `Date` reaches years past 9999, which
 * `toISOString` writes as `+010240-09-01` and a mention mustn't store, and throws past ±275,760.
 */
export function addDays(iso: string, days: number): string | null {
  const date = new Date(utc(iso) + days * DAY);
  if (Number.isNaN(date.getTime())) return null;
  const day = date.toISOString().slice(0, 10);
  return fromISODate(day) ? day : null;
}

/** Options for reading and writing dates. */
export interface DateOptions {
  /** The day it is now, as ISO 8601. Default: today, where the code runs. */
  today?: string | undefined;
  /** The locale to write in, and whose weeks `next friday` counts in, as `Intl` takes it. Default: the runtime's. */
  locale?: Intl.LocalesArgument | undefined;
}

/** "today" in the locale's words, with a capital: it begins the mention's text, in the locale's own case. */
export function relativeDay(days: number, locale: Intl.LocalesArgument) {
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const text = relative.format(days, "day");
  return text.charAt(0).toLocaleUpperCase(relative.resolvedOptions().locale) + text.slice(1);
}

/** A day as a mention shows it with the `"relative"` format: "Today", "Tomorrow", "Dec 12", "Jan 20, 2027". */
function relativeDate(day: string, today: string, locale: Intl.LocalesArgument): string {
  const date = fromISODate(day);
  if (!date) return day;
  const days = daysBetween(today, day);
  if (Math.abs(days) <= 1) return relativeDay(days, locale);
  const year = day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year }).format(date);
}

/** A date written out in full in the locale: "December 10, 2026", "10 décembre 2026". */
export function formatLongDate(iso: string, { locale }: Pick<DateOptions, "locale"> = {}): string {
  const date = fromISODate(iso);
  return date ? new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", year: "numeric" }).format(date) : iso;
}

// ── Times, ranges and formats ──

/** A time to the minute with its offset from UTC: `2026-12-10T15:00-08:00`, `2026-12-10T23:00Z`. */
const ISO_TIME = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const MINUTE = 60_000;

/** The moment an ISO time with its offset (`2026-12-10T15:00-08:00`) is, or null when `iso` isn't one. */
export function fromISODateTime(iso: string): Date | null {
  const match = ISO_TIME.exec(iso);
  return match && fromISODate(match[1] ?? "") ? new Date(Date.parse(iso)) : null;
}

/** Whether a time zone is one `Intl` knows: `"America/New_York"`, `"UTC"`. */
export function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The day and the 24-hour time a moment is at in a time zone; where the code runs without one. */
function wallClock(ms: number, timeZone: string | undefined): { day: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}` };
}

/** Minutes a time zone is ahead of UTC at a moment. */
const offsetAt = (ms: number, timeZone: string | undefined) => {
  const { day, time } = wallClock(ms, timeZone);
  return Math.round((Date.parse(`${day}T${time}Z`) - Math.floor(ms / MINUTE) * MINUTE) / MINUTE);
};

/** An offset in minutes as ISO 8601 writes it: `Z`, `-08:00`, `+05:30`. */
function offsetText(minutes: number): string {
  if (minutes === 0) return "Z";
  const abs = Math.abs(minutes);
  return `${minutes < 0 ? "-" : "+"}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

/**
 * `day` at `time` (`"15:00"`, 24-hour) in `timeZone`, or where the code runs without one, as an ISO
 * time with its offset: `toISODateTime("2026-12-10", "15:00", { timeZone: "America/Los_Angeles" })`
 * is `2026-12-10T15:00-08:00`. A time a clock skips as daylight saving starts is the hour before it.
 * Null for a day, time or time zone that isn't one.
 */
export function toISODateTime(day: string, time: string, { timeZone }: { timeZone?: string | undefined } = {}): string | null {
  if (!fromISODate(day) || !CLOCK.test(time) || (timeZone !== undefined && !isTimeZone(timeZone))) return null;
  const wall = Date.parse(`${day}T${time}Z`);
  // The zone's offset where the time would be at UTC, then again where that puts it: twice settles a
  // daylight-saving change between the two.
  const ms = wall - offsetAt(wall - offsetAt(wall, timeZone) * MINUTE, timeZone) * MINUTE;
  const at = wallClock(ms, timeZone);
  return `${at.day}T${at.time}${offsetText(offsetAt(ms, timeZone))}`;
}

/**
 * The day an ISO day or time is on, and its 24-hour time, in `timeZone` (or where the code runs):
 * `{ day: "2026-12-10", time: "15:00" }`. A day is the same day in every zone, with no time. Null for
 * anything else.
 */
export function dayAndTime(iso: string, timeZone?: string): { day: string; time: string | null } | null {
  if (fromISODate(iso)) return { day: iso, time: null };
  const moment = fromISODateTime(iso);
  return moment && (timeZone === undefined || isTimeZone(timeZone)) ? wallClock(moment.getTime(), timeZone) : null;
}

/**
 * How a date mention writes its days: `"relative"` ("Today", "Dec 12", the default), `"full"`
 * ("December 12, 2026"), or numbers in the order named ("12/12/2026", "2026/12/12").
 */
export type DateFormat = "relative" | "full" | "month-day-year" | "day-month-year" | "year-month-day";

/** The date formats, in the order a picker offers them. */
export const dateFormats: readonly DateFormat[] = ["relative", "full", "month-day-year", "day-month-year", "year-month-day"];

/** Whether a value is one of `dateFormats`. */
export const isDateFormat = (value: unknown): value is DateFormat => dateFormats.some((format) => format === value);

/**
 * What a date mention holds: a day or a time (`date`), the end of a range of the same kind
 * (`end`), the time zone its times are shown in (`timeZone`; else the reader's), and how its days
 * are written (`format`; else `"relative"`).
 */
export interface DateValue {
  /** An ISO day (`2026-12-10`) or time with its offset (`2026-12-10T15:00-08:00`). */
  date: string;
  /** The range's end, of the same kind as `date` and not before it; null for one day or time. */
  end?: string | null | undefined;
  /** An IANA time zone (`"Asia/Tokyo"`) the times are shown in, with its name; null for the reader's own, unnamed. */
  timeZone?: string | null | undefined;
  /** How its days are written; null for `"relative"`. */
  format?: DateFormat | null | undefined;
}

/** Whether two ISO values are of one kind: both days, or both times. */
const sameKind = (a: string, b: string) => !!fromISODate(a) === !!fromISODate(b);

/** Where an ISO day or time sorts: a day by its UTC midnight, a time by its moment. */
const sortKey = (iso: string) => (fromISODate(iso) ? utc(iso) : Date.parse(iso));

/**
 * `value` checked and in one form, or null when it isn't a date: a day or a time, an end of the same
 * kind (the two swapped when the end comes first), a time zone `Intl` knows, a format of
 * `dateFormats`; `"relative"` and the defaults as null.
 */
export function normalizeDate(value: string | DateValue): Filled<DateValue> | null {
  const { date, end = null, timeZone = null, format = null } = typeof value === "string" ? { date: value } : value;
  if (!dayAndTime(date) || (end !== null && (!dayAndTime(end) || !sameKind(date, end)))) return null;
  if ((timeZone !== null && !isTimeZone(timeZone)) || (format !== null && !isDateFormat(format))) return null;
  const [first, last] = end !== null && sortKey(end) < sortKey(date) ? [end, date] : [date, end];
  return { date: first, end: last, timeZone, format: format === "relative" ? null : format };
}

/** A day in `format`; the relative words against `today`. */
function formatDay(day: string, format: DateFormat | null, today: string, locale: Intl.LocalesArgument): string {
  const [year, month, date] = day.split("-");
  switch (format) {
    case "full":
      return formatLongDate(day, { locale });
    case "month-day-year":
      return `${month}/${date}/${year}`;
    case "day-month-year":
      return `${date}/${month}/${year}`;
    case "year-month-day":
      return `${year}/${month}/${date}`;
    default:
      return relativeDate(day, today, locale);
  }
}

/** A moment's time in the locale and zone, "3:00 PM", with the zone's short name when asked: "3:00 PM PST". */
function formatTime(ms: number, timeZone: string | undefined, locale: Intl.LocalesArgument, named: boolean): string {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone, timeZoneName: named ? "short" : undefined }).format(ms);
}

/**
 * A date mention's two ends as it shows them: `{ start: "Today 3:00 PM", end: "4:00 PM" }`, `end`
 * null without one. Days are written in its format, relative to `today` by default ("Today",
 * "Tomorrow", "Dec 12", "Jan 20, 2027"); times in the locale and its time zone, or the reader's, with
 * the zone's name after the last when it has one. An end on the start's day shows its time only.
 */
export function formatDateRange(value: string | DateValue, { today = toISODate(new Date()), locale }: DateOptions = {}): { start: string; end: string | null } {
  const checked = normalizeDate(value);
  if (!checked) return { start: typeof value === "string" ? value : value.date, end: null };
  const { date, end, timeZone, format } = checked;
  const zone = timeZone ?? undefined;
  const point = (iso: string, onDay: string | null, named: boolean) => {
    const at = dayAndTime(iso, zone);
    if (!at) return iso;
    const time = at.time === null ? null : formatTime(Date.parse(iso), zone, locale, named);
    if (time === null) return formatDay(at.day, format, today, locale);
    return at.day === onDay ? time : `${formatDay(at.day, format, today, locale)} ${time}`;
  };
  const named = timeZone !== null;
  if (end === null) return { start: point(date, null, named), end: null };
  return { start: point(date, null, false), end: point(end, dayAndTime(date, zone)?.day ?? null, named) };
}

export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** A day in English, "December 25, 2026". */
function dayLabel(iso: string): string {
  const match = ISO.exec(iso);
  const month = match && MONTHS[Number(match[2]) - 1];
  return match && month ? `${month.charAt(0).toUpperCase()}${month.slice(1)} ${Number(match[3])}, ${match[1]}` : iso;
}

/** An ISO day or time in English: "December 25, 2026", "December 25, 2026 3:00 PM UTC-8", at the offset it was written with. */
function pointLabel(iso: string): string {
  const match = ISO_TIME.exec(iso);
  if (!match) return dayLabel(iso);
  const [, day = "", hour = "", minute = "", offset = ""] = match;
  const h = Number(hour);
  const zone = offset === "Z" ? "UTC" : `UTC${offset[0]}${Number(offset.slice(1, 3))}${offset.endsWith(":00") ? "" : offset.slice(3)}`;
  return `${dayLabel(day)} ${h % 12 || 12}:${minute} ${h < 12 ? "AM" : "PM"} ${zone}`;
}

/**
 * A date mention's label, the text it is in plain text and Markdown: "December 25, 2026", with its
 * time at the offset it was written with ("December 25, 2026 3:00 PM UTC-8"), and a range's end after
 * an arrow. Always in English and from this table rather than `Intl`, so the stored text depends on
 * neither the writer's locale nor their browser's version of it. Readers see `formatDateRange` in their own.
 */
export function dateLabel(value: string | DateValue): string {
  const checked = normalizeDate(value);
  if (!checked) return typeof value === "string" ? value : value.date;
  return checked.end === null ? pointLabel(checked.date) : `${pointLabel(checked.date)} → ${pointLabel(checked.end)}`;
}
