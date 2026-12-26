import { plugin, type Extension } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { mentionLocale, mentionLocaleOf, dateFormats, isDateFormat } from "./dates";
import {
  datePickerPlugin,
  insertToday,
  dateMentionAttrs,
  insertDateMention,
  closeDatePicker,
  openDatePickerAt,
  setMentionDate,
  datePicker,
  datePickerOf,
  dateValueOf,
} from "./picker";

export type { DateFormat, DateFormatOptions, DateValue, ResolvedDateValue } from "./dates";
export type { DateSuggestion, Weekday } from "./dates";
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
 * `@editor-components/mentions/react` draws dates relative to today and `usePopup(dateMentions.picker)` builds the picker.
 */
export function dateMentions({ locale }: DateMentionsOptions = {}): Extension {
  return [
    plugin.of(datePickerPlugin()),
    locale === undefined ? [] : mentionLocale.of(locale),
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
  ];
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

/**
 * The date picker, opened by a click on a date mention, Enter on a selected one, Alt+↓ beside one,
 * or `/date`, as a popup: `usePopup(dateMentions.picker)` in React. Its `target` is `pickerOf`'s;
 * `setDate(value, target.pos)` changes the mention, and `close` closes it.
 */
dateMentions.picker = datePicker;

/** What a date mention holds, from its attributes; null for a node that isn't one, or holds no date. */
dateMentions.dateOf = dateValueOf;

/** The locale date mentions are shown in, or undefined for the runtime's. */
dateMentions.localeOf = mentionLocaleOf;
