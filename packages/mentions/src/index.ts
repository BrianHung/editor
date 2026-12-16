import { type Extension, Priority, defineInputRule, defineNodes, definePlugin, deleteBackward, union, withPriority } from "@editor-components/core";
import { type PastedInlineParser, pastedInlineParsers } from "@editor-components/extensions/clipboard";
import { pasteLinkChoices } from "@editor-components/extensions/link";
import { deleteMentionBefore, unmentionBackward, selectMentionBefore } from "./commands";
import { defineLinkLookups, linkMentionChoice, openLinkMentions, type ResolveLink } from "./links";
import { pageLinkRule, type ResolvePage } from "./rules";
import { defaultMentionKinds, type MentionKind, mentionSpec } from "./schema";

export { insertMention, unmentionBackward } from "./commands";
export type { LinkMetadata, ResolveLink } from "./links";
export type { ResolvePage } from "./rules";
export {
  defaultMentionKinds,
  type MentionAttrs,
  type MentionKind,
  type MentionSpecOptions,
  mentionAttrsOf,
  mentionSpec,
} from "./schema";

/** Options for `defineMentions`. */
export interface MentionsOptions {
  /** How each kind reads as plain text. Defaults to `@` before people, groups and dates, `#` before channels, and nothing before the rest. */
  kinds?: Record<string, MentionKind> | undefined;
  /** Turn a typed `[[Title]]` into a mention of the page this finds. Without it, `[[` is text. */
  resolvePage?: ResolvePage | undefined;
  /**
   * Looks up a web page's title and icon, for mentions of it. With it, a web address pasted over no
   * selection offers "Mention" in the paste menu (`pasteLinkChoices`): a chip with the site's icon and
   * the page's title, showing the address's host until this answers and the address if it fails.
   * It may answer at once or with a promise.
   */
  resolveLink?: ResolveLink | undefined;
  /**
   * What Backspace just after a mention does: `"delete"` it whole (the default), `"select"` it so the
   * next Backspace deletes it, or turn it back into `"text"`, less its last character.
   */
  backspace?: "delete" | "select" | "text" | undefined;
  /**
   * Whether a mention can be the selected node, as a click selects it. When false, the caret only
   * steps over it. Default true.
   */
  selectable?: boolean | undefined;
}

/** Notion's date, a day or a range, as a date mention reading as its first day. */
const notionDate: PastedInlineParser<"notion"> = {
  source: "notion",
  annotation: "d",
  toHTML(arg, ctx) {
    if (typeof arg !== "object" || arg === null || !("start_date" in arg) || typeof arg.start_date !== "string") return null;
    const start = arg.start_date;
    const end = "end_date" in arg && typeof arg.end_date === "string" && arg.end_date !== start ? arg.end_date : null;
    const attrs = { "data-node": "mention", "data-kind": "date", "data-id": end ? `${start}/${end}` : start, "data-date": start };
    return ctx.el("span", { ...attrs, ...(end && { "data-end": end }), "data-label": start }, start);
  },
};

/**
 * Mentions of people, pages, issues, channels, dates, web pages or any kind of your own: the `mention` node, and Backspace after one deleting it whole
 * (`backspace: "select"` selects it first; `"text"` turns it back into text). Insert one with
 * `insertMention` from an `@` completion. With `resolveLink`, a pasted web address can become a
 * mention of its page, from the paste menu. Dates, their picker and their words are
 * `defineDateMentions()` from `@editor-components/mentions/dates`, so an app without them doesn't load them.
 */
export function defineMentions({
  kinds = defaultMentionKinds,
  resolvePage,
  resolveLink,
  backspace = "delete",
  selectable = true,
}: MentionsOptions = {}): Extension<"mention", never> {
  const press = { delete: deleteMentionBefore, select: selectMentionBefore, text: unmentionBackward }[backspace];
  return union(
    defineNodes({ mention: mentionSpec({ kinds, selectable }) }),
    resolvePage ? defineInputRule(pageLinkRule(resolvePage)) : union(),
    withPriority(deleteBackward.handler(press), Priority.high),
    definePlugin(openLinkMentions()),
    pastedInlineParsers.of(notionDate),
    resolveLink ? union(pasteLinkChoices.of(linkMentionChoice), defineLinkLookups(resolveLink)) : union(),
  );
}
