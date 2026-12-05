import { Priority, defineInputRule, defineKeymap, defineNodes, union, withPriority } from "@editor-components/core";
import { mentionToText, selectMentionBefore } from "./commands";
import { pageLinkRule, type ResolvePage } from "./rules";
import { defaultMentionKinds, type MentionKind, mentionSpec } from "./schema";

export { insertMention, mentionToText, selectMentionBefore } from "./commands";
export { pageLinkRule, type ResolvePage } from "./rules";
export { defaultMentionKinds, type MentionAttrs, type MentionKind, mentionSpec } from "./schema";

/** Options for `defineMentions`. */
export interface MentionsOptions {
  /** How each kind reads as plain text. Defaults to `@` before people and nothing before pages. */
  kinds?: Record<string, MentionKind>;
  /** Turn a typed `[[Title]]` into a mention of the page this finds. Without it, `[[` is text. */
  resolvePage?: ResolvePage;
  /**
   * What Backspace just after a mention does: `"select"` it, so the next Backspace deletes it (the
   * default), or turn it back into `"text"`, less its last character, with its menu open again.
   */
  backspace?: "select" | "text";
}

/**
 * Mentions of people and pages: the `mention` node, and Backspace after one selecting it before it
 * deletes it (or, with `backspace: "text"`, turning it back into text). Insert one with `insertMention` from a menu the `@` trigger opens.
 */
export function defineMentions({ kinds = defaultMentionKinds, resolvePage, backspace = "select" }: MentionsOptions = {}) {
  return union(
    defineNodes({ mention: mentionSpec(kinds) }),
    ...(resolvePage ? [defineInputRule(({ schema }) => pageLinkRule(schema, resolvePage))] : []),
    // Above the base keys, whose Backspace would delete the mention outright.
    withPriority(defineKeymap({ Backspace: backspace === "text" ? mentionToText() : selectMentionBefore() }), Priority.high),
  );
}
