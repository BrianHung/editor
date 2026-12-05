import { Priority, defineInputRule, defineKeymap, defineNodes, union, withPriority } from "@editor-components/core";
import { selectMentionBefore } from "./commands";
import { pageLinkRule, type ResolvePage } from "./rules";
import { defaultMentionKinds, type MentionKind, mentionSpec } from "./schema";

export { insertMention, selectMentionBefore } from "./commands";
export { pageLinkRule, type ResolvePage } from "./rules";
export { defaultMentionKinds, type MentionAttrs, type MentionKind, mentionSpec } from "./schema";

/** Options for `defineMentions`. */
export interface MentionsOptions {
  /** How each kind reads as plain text. Defaults to `@` before people and nothing before pages. */
  kinds?: Record<string, MentionKind>;
  /** Turn a typed `[[Title]]` into a mention of the page this finds. Without it, `[[` is text. */
  resolvePage?: ResolvePage;
  /**
   * Whether a mention can be the selected node: arrows stop on it and Backspace selects it before
   * deleting it. When false, the caret steps over it and one Backspace deletes it.
   */
  selectable?: boolean;
}

/**
 * Mentions of people and pages: the `mention` node, and Backspace after one selecting it before it
 * deletes it. Insert one with `insertMention` from a menu the `@` trigger opens.
 */
export function defineMentions({ kinds = defaultMentionKinds, resolvePage, selectable = true }: MentionsOptions = {}) {
  return union(
    defineNodes({ mention: mentionSpec(kinds, { selectable }) }),
    ...(resolvePage ? [defineInputRule(({ schema }) => pageLinkRule(schema, resolvePage))] : []),
    // Above the base keys, whose Backspace would delete the mention outright.
    ...(selectable ? [withPriority(defineKeymap({ Backspace: selectMentionBefore() }), Priority.high)] : []),
  );
}
