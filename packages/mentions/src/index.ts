import { Priority, defineInputRule, defineNodes, definePlugin, deleteBackward, union, withPriority } from "@editor-components/core";
import { deleteMentionBefore, mentionBeforeToText, selectMentionBefore } from "./commands";
import { datePickerPlugin } from "./date-picker";
import { pageLinkRule, type ResolvePage } from "./rules";
import { defaultMentionKinds, type MentionKind, mentionSpec } from "./schema";

export { deleteMentionBefore, insertMention, mentionBeforeToText, selectMentionBefore } from "./commands";
export {
  closeDatePicker,
  type DatePicker,
  dateMention,
  datePickerOf,
  type InsertDateMentionOptions,
  insertDateMention,
  isDateMention,
  openDatePicker,
  setMentionDate,
} from "./date-picker";
export { type DateOptions, type DateSuggestion, dateSuggestions, formatDate, formatLongDate, fromISODate, parseDate, toISODate } from "./dates";
export { pageLinkRule, type ResolvePage } from "./rules";
export { defaultMentionKinds, type MentionAttrs, type MentionKind, type MentionSpecOptions, mentionAttrsOf, mentionSpec, mentionText } from "./schema";

/** Options for `defineMentions`. */
export interface MentionsOptions {
  /** How each kind reads as plain text. Defaults to `@` before people, groups and dates, `#` before channels, and nothing before the rest. */
  kinds?: Record<string, MentionKind>;
  /** Turn a typed `[[Title]]` into a mention of the page this finds. Without it, `[[` is text. */
  resolvePage?: ResolvePage;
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
}

/**
 * Mentions of people, pages, issues, channels, dates or any kind of your own: the `mention` node, and Backspace after one deleting it whole
 * (`backspace: "select"` selects it first; `"text"` turns it back into text). Insert one with
 * `insertMention` from an `@` completion, or a date with `insertDateMention`. A click on a date
 * mention, or Enter while it is selected, opens its picker (`datePickerOf`).
 */
export function defineMentions({ kinds = defaultMentionKinds, resolvePage, backspace = "delete", selectable = true }: MentionsOptions = {}) {
  const press = { delete: deleteMentionBefore, select: selectMentionBefore, text: mentionBeforeToText }[backspace];
  return union(
    defineNodes({ mention: mentionSpec({ kinds, selectable }) }),
    ...(resolvePage ? [defineInputRule(({ schema }) => pageLinkRule(schema, resolvePage))] : []),
    withPriority(deleteBackward.handler(press()), Priority.high),
    definePlugin(datePickerPlugin()),
  );
}
