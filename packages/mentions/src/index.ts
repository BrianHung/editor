import { Priority, defineInputRule, defineNodes, definePlugin, deleteBackward, union, withPriority } from "@editor-components/core";
import { pasteLinkChoices } from "@editor-components/extensions/link";
import { deleteMentionBefore, mentionBeforeToText, selectMentionBefore } from "./commands";
import { datePickerPlugin } from "./date-picker";
import { linkMentionChoice, linkMentionsPlugin, openLinkMentions, type ResolveLink } from "./links";
import { mentionLocale } from "./locale";
import { pageLinkRule, type ResolvePage } from "./rules";
import { defaultMentionKinds, type MentionKind, mentionSpec } from "./schema";

export { deleteMentionBefore, insertMention, mentionBeforeToText, selectMentionBefore } from "./commands";
export {
  changeMentionDate,
  closeDatePicker,
  type DateChange,
  type DatePicker,
  dateMention,
  datePickerOf,
  dateValueOf,
  hasDatePicker,
  type InsertDateMentionOptions,
  insertDateMention,
  isDateMention,
  openDatePicker,
  setMentionDate,
} from "./date-picker";
export {
  type DateFormat,
  type DateOptions,
  type DateSuggestion,
  type DateValue,
  dateFormats,
  dateLabel,
  dateSuggestions,
  dayAndTime,
  firstDayOfWeek,
  formatDate,
  formatDateRange,
  formatLongDate,
  fromISODate,
  fromISODateTime,
  isDateFormat,
  isTimeZone,
  normalizeDate,
  parseDate,
  toISODate,
  toISODateTime,
  type Weekday,
} from "./dates";
export { isLinkMention, type LinkMetadata, linkHost, linkMention, type ResolveLink } from "./links";
export { mentionLocaleOf } from "./locale";
export { pageLinkRule, type ResolvePage } from "./rules";
export {
  defaultMentionKinds,
  type MentionAttrs,
  type MentionKind,
  type MentionSpecOptions,
  mentionAttrsOf,
  mentionLabel,
  mentionSpec,
  mentionText,
} from "./schema";

/** Options for `defineMentions`. */
export interface MentionsOptions {
  /** How each kind reads as plain text. Defaults to `@` before people, groups and dates, `#` before channels, and nothing before the rest. */
  kinds?: Record<string, MentionKind>;
  /** Turn a typed `[[Title]]` into a mention of the page this finds. Without it, `[[` is text. */
  resolvePage?: ResolvePage;
  /**
   * Looks up a web page's title and icon, for mentions of it. With it, a web address pasted over no
   * selection offers "Mention" in the paste menu (`pasteLinkChoices`): a chip with the site's icon and
   * the page's title, showing the address's host until this answers and the address if it fails.
   * It may answer at once or with a promise.
   */
  resolveLink?: ResolveLink;
  /**
   * What Backspace just after a mention does: `"delete"` it whole (the default), `"select"` it so the
   * next Backspace deletes it, or turn it back into `"text"`, less its last character.
   */
  backspace?: "delete" | "select" | "text";
  /**
   * Whether a mention can be the selected node, as a click selects it. When false, the caret only
   * steps over it. Default true.
   */
  selectable?: boolean;
  /**
   * The locale dates are shown in, as `Intl` takes it: by `MentionView`, the `@` list's days and the
   * picker, all read with `mentionLocaleOf(state)`. Default: the runtime's. What a date mention stores,
   * and reads as in plain text, doesn't depend on it.
   */
  locale?: Intl.LocalesArgument;
}

/**
 * Mentions of people, pages, issues, channels, dates, web pages or any kind of your own: the `mention` node, and Backspace after one deleting it whole
 * (`backspace: "select"` selects it first; `"text"` turns it back into text). Insert one with
 * `insertMention` from an `@` completion, or a date with `insertDateMention`. A click on a date
 * mention, Enter while it is selected, or Alt+↓ beside it opens its picker (`datePickerOf`). With
 * `resolveLink`, a pasted web address can become a mention of its page, from the paste menu.
 */
export function defineMentions({
  kinds = defaultMentionKinds,
  resolvePage,
  resolveLink,
  backspace = "delete",
  selectable = true,
  locale,
}: MentionsOptions = {}) {
  const press = { delete: deleteMentionBefore, select: selectMentionBefore, text: mentionBeforeToText }[backspace];
  return union(
    defineNodes({ mention: mentionSpec({ kinds, selectable }) }),
    ...(resolvePage ? [defineInputRule(({ schema }) => pageLinkRule(schema, resolvePage))] : []),
    withPriority(deleteBackward.handler(press()), Priority.high),
    definePlugin(datePickerPlugin()),
    definePlugin(openLinkMentions()),
    ...(resolveLink ? [pasteLinkChoices.of(linkMentionChoice), definePlugin(() => linkMentionsPlugin(resolveLink))] : []),
    locale === undefined ? union() : mentionLocale.of(locale),
  );
}
