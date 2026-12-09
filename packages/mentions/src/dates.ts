/**
 * Dates as a date mention keeps them: a day on the calendar, written as ISO 8601 (`2026-12-10`), with
 * no time and no time zone, so a date means the same day to every reader.
 */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY = 86_400_000;

/** `date`'s day where it is read, as ISO 8601: `2026-12-10`. */
export function toISODate(date: Date): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The local midnight starting an ISO 8601 day, or null when `iso` isn't one. */
export function fromISODate(iso: string): Date | null {
  const match = ISO.exec(iso);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const date = new Date(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : null;
}

/** Whole days from `from` to `to`, two ISO days, counted on the calendar (a daylight-saving change is still one day). */
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / DAY);

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Options for reading and writing dates. */
export interface DateOptions {
  /** The day it is now, as ISO 8601. Default: today, where the code runs. */
  today?: string;
  /** The locale to write in, as `Intl` takes it. Default: the runtime's. */
  locale?: Intl.LocalesArgument;
}

/**
 * A date as a mention shows it, worked out from the day it is: "Today", "Tomorrow", "Yesterday",
 * else the month and day ("Dec 12"), with the year when it isn't this one ("Jan 20, 2027"). Words
 * and order are the locale's, from `Intl`.
 */
export function formatDate(iso: string, { today = toISODate(new Date()), locale }: DateOptions = {}): string {
  const date = fromISODate(iso);
  if (!date) return iso;
  const days = daysBetween(today, iso);
  if (Math.abs(days) <= 1) {
    // "today" begins a sentence's worth of text in a mention, so its first letter is a capital, in the locale's own case.
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    const text = relative.format(days, "day");
    return text.charAt(0).toLocaleUpperCase(relative.resolvedOptions().locale) + text.slice(1);
  }
  const year = date.getFullYear() === fromISODate(today)?.getFullYear() ? undefined : "numeric";
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year }).format(date);
}

/** A date written out in full, as a date mention's label keeps it for plain text: "December 10, 2026". */
export function formatLongDate(iso: string, { locale }: Pick<DateOptions, "locale"> = {}): string {
  const date = fromISODate(iso);
  return date ? new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", year: "numeric" }).format(date) : iso;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** A weekday or month named in full or by its first three letters or more (`fri`, `sept`). */
const named = (names: string[], word: string) => (word.length >= 3 ? names.findIndex((name) => name.startsWith(word)) : -1);

const weekdayOf = (iso: string) => new Date(Date.parse(`${iso}T00:00Z`)).getUTCDay();

/** Days are counted in weeks that start on Sunday, as `Date.getDay` counts them. */
function weekday(today: string, day: number, which: "next" | "last" | "coming"): string {
  const now = weekdayOf(today);
  if (which === "coming") return addDays(today, ((day - now + 6) % 7) + 1);
  if (which === "last") return addDays(today, -(((now - day + 6) % 7) + 1));
  // The day in next week: "next friday" on a Wednesday is nine days on, not two.
  return addDays(today, 7 - now + day);
}

/**
 * The day `text` names, as ISO 8601, or null: `today`, `tomorrow`, `yesterday`; a weekday (`fri`,
 * the coming one), `next friday` (in next week) or `last friday`; `in 3 days`, `2 weeks ago`;
 * `dec 25`, `25 december`, `december 25, 2027`; or `2026-12-25`. English words, any case.
 */
export function parseDate(text: string, { today = toISODate(new Date()) }: Pick<DateOptions, "today"> = {}): string | null {
  const words = text.trim().toLowerCase().replace(/[,.]/g, " ").split(/\s+/).filter(Boolean);
  const phrase = words.join(" ");
  if (!phrase) return null;
  if (fromISODate(phrase)) return phrase;
  if (phrase === "today" || phrase === "now") return today;
  if (phrase === "tomorrow") return addDays(today, 1);
  if (phrase === "yesterday") return addDays(today, -1);

  const [first = "", second = "", third = ""] = words;
  if (words.length === 1 && named(WEEKDAYS, first) >= 0) return weekday(today, named(WEEKDAYS, first), "coming");
  if (words.length === 2 && (first === "next" || first === "last" || first === "this") && named(WEEKDAYS, second) >= 0) {
    return weekday(today, named(WEEKDAYS, second), first === "this" ? "coming" : first);
  }

  const count = Number(words.length === 3 && first === "in" ? second : words.length === 3 && third === "ago" ? first : Number.NaN);
  const unit = words.length === 3 ? (first === "in" ? third : second) : "";
  if (Number.isInteger(count) && /^(day|week)s?$/.test(unit)) {
    const days = count * (unit.startsWith("week") ? 7 : 1);
    return addDays(today, first === "in" ? days : -days);
  }

  // A month and a day, either way round, and maybe a year.
  if (words.length === 2 || words.length === 3) {
    const monthFirst = named(MONTHS, first) >= 0;
    const month = named(MONTHS, monthFirst ? first : second);
    const day = Number(monthFirst ? second : first);
    const year = words.length === 3 ? Number(third) : Number(today.slice(0, 4));
    if (month < 0 || !Number.isInteger(day) || !Number.isInteger(year) || year < 1000) return null;
    const iso = `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return fromISODate(iso) ? iso : null;
  }
  return null;
}

/** A day the `@` list offers for what has been typed: its words, and the day. */
export interface DateSuggestion {
  /** What it is called: "Today", "Next Friday", or the day written out. */
  label: string;
  /** The day, as ISO 8601. */
  date: string;
}

const title = (phrase: string) => phrase.replace(/\b\w/g, (c) => c.toUpperCase());

/** The words a date can be found by, each with what it means, in the order the list offers them. */
const PHRASES = [
  "today",
  "tomorrow",
  "yesterday",
  ...WEEKDAYS.map((day) => day),
  ...WEEKDAYS.map((day) => `next ${day}`),
  ...WEEKDAYS.map((day) => `last ${day}`),
];

/**
 * The days a query in the `@` list may mean: those whose words it starts (`tom` is Tomorrow, `next f`
 * Next Friday), or the day it names (`dec 25`). With nothing typed, Today and Tomorrow. Each once,
 * the closest match first; none for a query that names no day.
 */
export function dateSuggestions(query: string, { today = toISODate(new Date()), locale }: DateOptions = {}): DateSuggestion[] {
  const typed = query.trim().toLowerCase().replace(/\s+/g, " ");
  const phrases = typed ? PHRASES.filter((phrase) => phrase.startsWith(typed) && (typed.length >= 2 || phrase === typed)) : ["today", "tomorrow"];
  const suggestions = phrases.flatMap((phrase) => {
    const date = parseDate(phrase, { today });
    return date ? [{ label: title(phrase), date }] : [];
  });
  const exact = parseDate(typed, { today });
  if (exact && !suggestions.some((s) => s.date === exact)) suggestions.unshift({ label: formatLongDate(exact, { locale }), date: exact });
  return suggestions;
}
