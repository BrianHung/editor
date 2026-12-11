import { defineInputRule, defineKeymap, defineNodes, isActive, toggleWrap, union } from "@editor-components/core";
import { blockTypes, turnInto } from "../block-types";
import type { Command } from "prosemirror-state";
import { wrappingInputRule } from "prosemirror-inputrules";
import { nodeType } from "../utils/schema";

/** Options for `defineBlockquote`. */
export interface BlockquoteOptions {
  /** What typing makes a quote: Markdown's `> ` by default, or `" ` where `> ` makes a toggle list. */
  trigger?: ">" | '"';
}

/** Wrap the selection in a quote, or lift it out of one. */
export const toggleBlockquote: Command = toggleWrap("blockquote");

/** A quote: `> ` as you type (or `" `), ⌘⇧9, and `toggleBlockquote`. */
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
    defineKeymap({ "Mod-Shift-9": toggleBlockquote }),
    defineInputRule(({ schema }) => wrappingInputRule(trigger === ">" ? /^\s*>\s$/ : /^["“”]\s$/, nodeType(schema, "blockquote"))),
    blockTypes.of({
      id: "quote",
      title: "Quote",
      description: "Capture a quote.",
      group: "block",
      keywords: ["blockquote"],
      icon: "quote",
      markdown: trigger,
      keys: "Mod-Shift-9",
      node: "blockquote",
      turnInto: turnInto(toggleBlockquote, { into: "blockquote", children: true }),
      isActive: (state) => isActive(state, "blockquote"),
    }),
  );
}
