import { plugins, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { mentionLocale } from "./locale";
import { datePickerPlugin, insertToday } from "./picker";

export {
  type DateFormat,
  type DateOptions,
  type DateValue,
  dateFormats,
  dateLabel,
  dayAndTime,
  formatDateRange,
  formatLongDate,
  fromISODate,
  isDateFormat,
  toISODate,
} from "./dates";
export { type DateSuggestion, dateSuggestions, firstDayOfWeek, type Weekday } from "./parse";
export { mentionLocaleOf } from "./locale";
export {
  closeDatePicker,
  type DateChange,
  type DatePicker,
  dateMentionAttrs,
  datePickerOf,
  dateValueOf,
  type InsertDateMentionOptions,
  insertDateMention,
  insertToday,
  openDatePickerAt,
  setMentionDate,
} from "./picker";

/** Options for `dateMentions`. */
export interface DateMentionsOptions {
  /**
   * The locale dates are shown in, as `Intl` takes it: by `DateMentionView`, the `@` list's days and
   * the picker, all read with `mentionLocaleOf(state)`. Default: the runtime's. What a date mention
   * stores, and reads as in plain text, doesn't depend on it.
   */
  locale?: Intl.LocalesArgument | undefined;
}

/**
 * Date mentions: a `mention` of `kind: "date"` (`dateMentionAttrs`, `insertDateMention`) holding a day or
 * a time, or a range, as ISO 8601, and its picker's state. A click on a date mention, Enter while it
 * is selected, or Alt+↓ beside it opens its picker (`datePickerOf`). Add it beside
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
