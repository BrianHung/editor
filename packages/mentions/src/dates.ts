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
const utc = (iso: string) => Date.parse(`${iso}T00:00Z`);

/** Whole days from `from` to `to`, two ISO days. */
const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY);

/**
 * `days` after `iso`, or null past what an ISO day holds. `Date` reaches years past 9999, which
 * `toISOString` writes as `+010240-09-01` and a mention mustn't store, and throws past ±275,760.
 */
function addDays(iso: string, days: number): string | null {
  const date = new Date(utc(iso) + days * DAY);
  if (Number.isNaN(date.getTime())) return null;
  const day = date.toISOString().slice(0, 10);
  return fromISODate(day) ? day : null;
}

/** Options for reading and writing dates. */
export interface DateOptions {
  /** The day it is now, as ISO 8601. Default: today, where the code runs. */
  today?: string;
  /** The locale to write in, and whose weeks `next friday` counts in, as `Intl` takes it. Default: the runtime's. */
  locale?: Intl.LocalesArgument;
}

/** "today" in the locale's words, with a capital: it begins the mention's text, in the locale's own case. */
function relativeDay(days: number, locale: Intl.LocalesArgument) {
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
export function toISODateTime(day: string, time: string, { timeZone }: { timeZone?: string } = {}): string | null {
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
 * ("December 12, 2026"), or numbers in the order named ("12/12/2026", "2026/12/12"), as Notion's
 * date formats are.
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
  end?: string | null;
  /** An IANA time zone (`"Asia/Tokyo"`) the times are shown in, with its name; null for the reader's own, unnamed. */
  timeZone?: string | null;
  /** How its days are written; null for `"relative"`. */
  format?: DateFormat | null;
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
export function normalizeDate(value: string | DateValue): Required<DateValue> | null {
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

/**
 * A date as a mention shows it: "Today", "Tomorrow", "Yesterday", else the month and day ("Dec 12"),
 * with the year when it isn't this one ("Jan 20, 2027"); with its time ("Today 3:00 PM"), and a range
 * with an arrow ("Today 3:00 PM → Dec 12 5:00 PM"). Words and order are the locale's, from `Intl`;
 * see `formatDateRange`.
 */
export function formatDate(value: string | DateValue, options: DateOptions = {}): string {
  const { start, end } = formatDateRange(value, options);
  return end === null ? start : `${start} → ${end}`;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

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

/** A weekday or month named in full or by its first three letters or more (`fri`, `sept`). */
const named = (names: string[], word: string) => (word.length >= 3 ? names.findIndex((name) => name.startsWith(word)) : -1);

/** 0 for Sunday to 6 for Saturday, as `Date.getDay`. */
const weekdayOf = (iso: string) => new Date(utc(iso)).getUTCDay();

/** A day of the week, 0 for Sunday to 6 for Saturday, as `Date.getDay` counts. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const WEEK = [0, 1, 2, 3, 4, 5, 6] as const;

/**
 * The day a locale's week starts on, 0 for Sunday as `Date.getDay` counts: Sunday in the US, Monday
 * in France. From `Intl.Locale`'s week info (`getWeekInfo()`, or the older `weekInfo` getter);
 * where the runtime has neither (Firefox before 130), Monday, as ISO 8601 has it.
 */
export function firstDayOfWeek(locale?: Intl.LocalesArgument): Weekday {
  const tag = new Intl.DateTimeFormat(locale).resolvedOptions().locale;
  const it = new Intl.Locale(tag);
  const info: unknown = "getWeekInfo" in it && typeof it.getWeekInfo === "function" ? it.getWeekInfo() : "weekInfo" in it ? it.weekInfo : null;
  // Intl counts Monday 1 to Sunday 7.
  const first = typeof info === "object" && info && "firstDay" in info && typeof info.firstDay === "number" ? WEEK[info.firstDay % 7] : undefined;
  return first ?? 1;
}

/**
 * A weekday relative to `today`:
 *
 * - `coming`: the next one after today, one to seven days on (`friday` on a Friday is next week's).
 * - `last`: the one before today, one to seven days back.
 * - `next`: the one in next week, the week counted from the locale's first day; but never the coming
 *   one, so `next friday` and `friday` are always two days. When the coming one is already in next
 *   week (`next monday` on a Wednesday, in a week from Sunday), it is the one after that.
 */
function weekday(today: string, day: number, which: "next" | "last" | "coming", locale: Intl.LocalesArgument): string | null {
  const now = weekdayOf(today);
  const coming = ((day - now + 6) % 7) + 1;
  if (which === "coming") return addDays(today, coming);
  if (which === "last") return addDays(today, -(((now - day + 6) % 7) + 1));
  const first = firstDayOfWeek(locale);
  // Days from today to the start of next week, then into it.
  const inNextWeek = 7 - ((now - first + 7) % 7) + ((day - first + 7) % 7);
  return addDays(today, inNextWeek === coming ? coming + 7 : inNextWeek);
}

/** A count of days or weeks, as typed: one to five digits, no sign, no exponent. */
const COUNT = /^\d{1,5}$/;

/**
 * A month and a day, and maybe a year. Without one, its next time from today on: `dec 5` typed on
 * December 26 is next year's, and `feb 29` the next leap year's.
 */
function monthDay(today: string, month: number, day: string, year: string | undefined): string | null {
  if (!/^\d{1,2}$/.test(day) || (year !== undefined && !/^\d{4}$/.test(year))) return null;
  const iso = (y: number) => `${String(y).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
  if (year !== undefined) return fromISODate(iso(Number(year))) ? iso(Number(year)) : null;
  // ISO days sort as strings. Eight years covers a February 29 across a century that skips one.
  for (let y = Number(today.slice(0, 4)); y <= Number(today.slice(0, 4)) + 8; y++) {
    const at = iso(y);
    if (fromISODate(at) && at >= today) return at;
  }
  return null;
}

/**
 * The day `text` names, as ISO 8601, or null: `today`, `tomorrow`, `yesterday`; a weekday (`fri`,
 * the coming one), `next friday` (in next week, never the coming one) or `last friday`; `in 3 days`,
 * `2 weeks ago`; `dec 25`, `25 december` (the next one from today), `december 25, 2027`; or
 * `2026-12-25`. English words, any case. Never a day past 9999.
 */
export function parseDate(text: string, { today = toISODate(new Date()), locale }: DateOptions = {}): string | null {
  const words = text.trim().toLowerCase().replace(/[,.]/g, " ").split(/\s+/).filter(Boolean);
  const phrase = words.join(" ");
  if (!phrase) return null;
  if (fromISODate(phrase)) return phrase;
  if (phrase === "today" || phrase === "now") return today;
  if (phrase === "tomorrow") return addDays(today, 1);
  if (phrase === "yesterday") return addDays(today, -1);

  const [first = "", second = "", third] = words;
  if (words.length === 1 && named(WEEKDAYS, first) >= 0) return weekday(today, named(WEEKDAYS, first), "coming", locale);
  if (words.length === 2 && (first === "next" || first === "last" || first === "this") && named(WEEKDAYS, second) >= 0) {
    return weekday(today, named(WEEKDAYS, second), first === "this" ? "coming" : first, locale);
  }

  if (words.length === 3) {
    const ahead = first === "in";
    const [count = "", unit = ""] = ahead ? [second, third] : third === "ago" ? [first, second] : [];
    if (COUNT.test(count) && /^(day|week)s?$/.test(unit)) {
      const days = Number(count) * (unit.startsWith("week") ? 7 : 1);
      return addDays(today, ahead ? days : -days);
    }
  }

  // A month and a day, either way round, and maybe a year.
  if (words.length === 2 || words.length === 3) {
    const monthFirst = named(MONTHS, first) >= 0;
    const month = named(MONTHS, monthFirst ? first : second);
    return month < 0 ? null : monthDay(today, month, monthFirst ? second : first, third);
  }
  return null;
}

/** A day the `@` list offers for what has been typed: its words, and the day. */
export interface DateSuggestion {
  /** What it is called, in the locale: "Today", "Friday, Dec 18", or the day written out. */
  label: string;
  /** The day, as ISO 8601. */
  date: string;
}

/** The words a date can be found by, in the order the list offers them. */
const PHRASES = ["today", "tomorrow", "yesterday", ...WEEKDAYS, ...WEEKDAYS.map((day) => `next ${day}`), ...WEEKDAYS.map((day) => `last ${day}`)];

/** A suggestion's name in the locale: the relative word for the days next to today, else its weekday and day. */
function suggestionLabel(date: string, today: string, locale: Intl.LocalesArgument) {
  const days = daysBetween(today, date);
  if (Math.abs(days) <= 1) return relativeDay(days, locale);
  const day = fromISODate(date);
  const year = date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return day ? new Intl.DateTimeFormat(locale, { weekday: "long", month: "short", day: "numeric", year }).format(day) : date;
}

/**
 * The days a query in the `@` list may mean: those whose words it starts (`tom` is Tomorrow, `next f`
 * the Friday in next week), or the day it names (`dec 25`). With nothing typed, Today and Tomorrow.
 * Each once, the closest match first; none for a query that names no day. The query's words are
 * English; the labels are the locale's, from `Intl`.
 */
export function dateSuggestions(query: string, { today = toISODate(new Date()), locale }: DateOptions = {}): DateSuggestion[] {
  const typed = query.trim().toLowerCase().replace(/\s+/g, " ");
  const phrases = typed ? PHRASES.filter((phrase) => phrase.startsWith(typed) && (typed.length >= 2 || phrase === typed)) : ["today", "tomorrow"];
  const suggestions = phrases.flatMap((phrase) => {
    const date = parseDate(phrase, { today, locale });
    return date ? [{ label: suggestionLabel(date, today, locale), date }] : [];
  });
  // A day named outright (`dec 25`) is written out, first.
  const exact = parseDate(typed, { today, locale });
  if (exact && !suggestions.some((s) => s.date === exact)) suggestions.unshift({ label: formatLongDate(exact, { locale }), date: exact });
  return suggestions;
}
