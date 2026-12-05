import { defineInputRule, defineKeymap, defineNodes, toggleWrap, union } from "@editor-components/core";
import { wrappingInputRule } from "prosemirror-inputrules";

/** Options for `defineBlockquote`. */
export interface BlockquoteOptions {
  /**
   * What typing makes a quote. Markdown's and Slack's `> ` by default; Notion's `" ` where `> ` is a
   * toggle (defineToggleList takes `> ` when this is set).
   */
  trigger?: ">" | '"';
}

/** Wrap the selection in a quote, or lift it out of one. */
export const toggleBlockquote = () => toggleWrap("blockquote");

/** A quote: `> ` as you type (or Notion's `" `), ⌘⇧9, and `toggleBlockquote()`. */
export function defineBlockquote({ trigger = ">" }: BlockquoteOptions = {}) {
  return union(
    defineNodes({
      blockquote: {
        content: "block+",
        group: "block",
        defining: true,
        parseDOM: [{ tag: "blockquote" }],
        toDOM: () => ["blockquote", 0],
      },
    }),
    defineKeymap({ "Mod-Shift-9": toggleBlockquote() }),
    defineInputRule(({ schema }) => wrappingInputRule(trigger === ">" ? /^\s*>\s$/ : /^["“”]\s$/, schema.nodes.blockquote!)),
  );
}
