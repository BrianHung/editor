import { plugins, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { mentionLocale, mentionLocaleOf } from "./locale";
import {
  datePickerPlugin,
  insertToday,
  dateMentionAttrs,
  insertDateMention,
  closeDatePicker,
  openDatePickerAt,
  setMentionDate,
  datePickerOf,
  dateValueOf,
} from "./picker";
import { dateFormats, isDateFormat, dateLabel, dayAndTime, formatDateRange, formatLongDate, fromISODate, toISODate } from "./dates";
import { firstDayOfWeek, dateSuggestions } from "./parse";

export type { DateFormat, DateOptions, DateValue } from "./dates";
export type { DateSuggestion, Weekday } from "./parse";
export type { DateChange, DatePicker, InsertDateMentionOptions } from "./picker";

/** Options for `dateMentions`. */
export interface DateMentionsOptions {
  /**
   * The locale dates are shown in, as `Intl` takes it: by `DateMentionView`, the `@` list's days and
   * the picker, all read with `dateMentions.localeOf(state)`. Default: the runtime's. What a date mention
   * stores, and reads as in plain text, doesn't depend on it.
   */
  locale?: Intl.LocalesArgument | undefined;
}

/**
 * Date mentions: a `mention` of `kind: "date"` (`dateMentionAttrs`, `dateMentions.insert`) holding a day or
 * a time, or a range, as ISO 8601, and its picker's state. A click on a date mention, Enter while it
 * is selected, or Alt+↓ beside it opens its picker (`dateMentions.pickerOf`). Add it beside
 * `mentions()`, which has the node; in React, `dateMentions()` from
 * `@editor-components/mentions/react` draws dates relative to today and `useDatePicker()` builds the picker.
 */
export function dateMentions({ locale }: DateMentionsOptions = {}) {
  return union(
    plugins.of(datePickerPlugin()),
    locale === undefined ? union() : mentionLocale.of(locale),
    blockType.of({
      id: "date",
      title: "Date",
      description: "Insert today's date, then pick another.",
      group: "inline",
      keywords: ["today", "calendar", "day", "mention", "reminder"],
      icon: "date",
      node: "mention",
      insert: insertToday,
    }),
  );
}

/**
 * The attributes of a mention of a day or a time, or a range of either, given as ISO 8601 (`normalizeDate`):
 * `kind: "date"`, its `date`, `end`, `timeZone` and `format`; as its id the date, or a range as ISO
 * 8601 writes one (`2026-12-10/2026-12-12`); and as its label the date written out in English
 * ("December 25, 2026", `dateLabel`), which is its plain text whoever wrote it. Null when it isn't a date.
 */
dateMentions.attrsFor = dateMentionAttrs;

/** The date formats, in the order a picker offers them. */
dateMentions.formats = dateFormats;

/** Whether a value is one of `dateFormats`. */
dateMentions.isFormat = isDateFormat;

/**
 * A date mention's label, the text it is in plain text and Markdown: "December 25, 2026", with its
 * time at the offset it was written with ("December 25, 2026 3:00 PM UTC-8"), and a range's end after
 * an arrow. Always in English and from this table rather than `Intl`, so the stored text depends on
 * neither the writer's locale nor their browser's version of it. Readers see `formatDateRange` in their own.
 */
dateMentions.label = dateLabel;

/**
 * The day an ISO day or time is on, and its 24-hour time, in `timeZone` (or where the code runs):
 * `{ day: "2026-12-10", time: "15:00" }`. A day is the same day in every zone, with no time. Null for
 * anything else.
 */
dateMentions.dayAndTime = dayAndTime;

/**
 * A date mention's two ends as it shows them: `{ start: "Today 3:00 PM", end: "4:00 PM" }`, `end`
 * null without one. Days are written in its format, relative to `today` by default ("Today",
 * "Tomorrow", "Dec 12", "Jan 20, 2027"); times in the locale and its time zone, or the reader's, with
 * the zone's name after the last when it has one. An end on the start's day shows its time only.
 */
dateMentions.formatRange = formatDateRange;

/** A date written out in full in the locale: "December 10, 2026", "10 décembre 2026". */
dateMentions.formatLong = formatLongDate;

/** The local midnight starting an ISO 8601 day, or null when `iso` isn't one (`2026-02-30`, `+010240-09-01`). */
dateMentions.fromISO = fromISODate;

/** `date`'s day where it is read, as ISO 8601: `2026-12-10`. */
dateMentions.toISO = toISODate;

/**
 * The day a locale's week starts on, 0 for Sunday as `Date.getDay` counts: Sunday in the US, Monday
 * in France. From `Intl.Locale`'s week info (`getWeekInfo()`, or the older `weekInfo` getter);
 * where the runtime has neither (Firefox before 130), Monday, as ISO 8601 has it.
 */
dateMentions.firstDayOfWeek = firstDayOfWeek;

/**
 * The days a query in the `@` list may mean: those whose words it starts (`tom` is Tomorrow, `next f`
 * the Friday in next week), or the day it names (`dec 25`). With nothing typed, Today and Tomorrow.
 * Each once, the closest match first; none for a query that names no day. The query's words are
 * English; the labels are the locale's, from `Intl`.
 */
dateMentions.suggestions = dateSuggestions;

/** Put a mention of today in, with its picker open on it: the `/` menu's "Date". Today when it runs, not when a menu made it. */
dateMentions.insertToday = insertToday;

/** Put a mention of `date`, a day or time or a range as ISO 8601, in, followed by a space, as `mentions.insert` does. */
dateMentions.insert = insertDateMention;

/** Close the date picker. */
dateMentions.closePicker = closeDatePicker;

/** Open the date picker on the date mention at `pos`, as a click on it does. */
dateMentions.openPickerAt = openDatePickerAt;

/**
 * Point the date mention at `pos` (by default the one its picker is open on, or else the selected
 * one) at another day or time, or range, or change it as its picker does:
 * an ISO string; a `DateValue`, whose `end`, `timeZone` and `format` are kept when left out; or a
 * `DateChange`: days picked on the calendar, a time, an end or times added or taken off, a format or
 * a time zone. Doesn't apply to what isn't a date mention, to a value that isn't a date
 * (`normalizeDate`) or a change that makes none (a time for a mention of days), or to the date it has.
 */
dateMentions.setDate = setMentionDate;

/** The date mention whose picker is open, if any. */
dateMentions.pickerOf = datePickerOf;

/** What a date mention holds, from its attributes; null for a node that isn't one, or holds no date. */
dateMentions.dateOf = dateValueOf;

/** The locale date mentions are shown in, or undefined for the runtime's. */
dateMentions.localeOf = mentionLocaleOf;
