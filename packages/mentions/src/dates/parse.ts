import { addDays, type DateOptions, daysBetween, formatLongDate, fromISODate, MONTHS, relativeDay, toISODate, utc } from "./dates";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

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
 * A weekday relative to `today`: `coming` is the next one, `last` the one before, and `next` the
 * one in next week but never the coming one.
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
