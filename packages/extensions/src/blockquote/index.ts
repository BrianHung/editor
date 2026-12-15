import { defineInputRule, defineKeymap, defineNodes, insertParagraph, isActive, toggleWrap, union } from "@editor-components/core";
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

/**
 * Enter in a quote's last line: a text block after the quote, taking the text after the cursor, for
 * a quote written as one block (Shift-Enter breaking its lines). At a line's start, and on an empty
 * line, Enter is left its own: a line above, and leaving the quote.
 */
export const leaveQuote: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if ($from.depth < 2 || !$from.sameParent($to) || $from.parentOffset === 0 || $from.parent.type.spec.code) return false;
  const quote = $from.node(-1);
  if (quote.type.name !== "blockquote" || $from.index(-1) !== quote.childCount - 1) return false;
  const rest = $to.parent.content.cut($to.parentOffset);
  return insertParagraph($from.after(-1), { content: rest })(state, dispatch && ((tr) => dispatch(tr.delete($from.pos, $from.end()))));
};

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
