import { defineCommand, defineInputRule, defineNodes, enter, insertParagraph, isActive, isInCode, Priority, toggleWrap, union } from "@editor-components/core";
import { blockTypes, turnInto } from "../block-types";
import type { Command } from "prosemirror-state";
import { wrappingInputRule } from "prosemirror-inputrules";
import { nodeType } from "../utils/schema";

/** Options for `defineBlockquote`. */
export interface BlockquoteOptions {
  /** What typing makes a quote: Markdown's `> ` by default, or `" ` where `> ` makes a toggle list. */
  trigger?: ">" | '"' | undefined;
  /**
   * What Enter does in a quote: `"continue"` (the default), a new line in the quote until one is left
   * empty, which leaves it, as Markdown and Linear quote; or `"leave"`, the next block after the
   * quote, for a quote written as one block whose lines Shift+Enter breaks (`leaveQuote`), as Notion's.
   */
  enter?: "continue" | "leave" | undefined;
}

/** Wrap the selection in a quote, or lift it out of one: ⌘⇧9. Move it with `toggleBlockquote.keys(keys)`. */
export const toggleBlockquote = defineCommand({
  name: "toggleBlockquote",
  keys: ["Mod-Shift-9"],
  priority: Priority.default,
  fallback: toggleWrap("blockquote"),
});

/**
 * Enter in a quote's last line: a text block after the quote, taking the text after the cursor, for
 * a quote written as one block (Shift-Enter breaking its lines). At a line's start, and on an empty
 * line, Enter is left its own: a line above, and leaving the quote.
 */
export const leaveQuote: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if ($from.depth < 2 || !$from.sameParent($to) || $from.parentOffset === 0 || isInCode($from)) return false;
  const quote = $from.node(-1);
  if (quote.type.name !== "blockquote" || $from.index(-1) !== quote.childCount - 1) return false;
  const rest = $to.parent.content.cut($to.parentOffset);
  return insertParagraph($from.after(-1), { content: rest })(state, dispatch && ((tr) => dispatch(tr.delete($from.pos, $from.end()))));
};

/** A quote: `> ` as you type (or `" `), ⌘⇧9, `toggleBlockquote`, and Enter as `enter` says. */
export function defineBlockquote({ trigger = ">", enter: onEnter = "continue" }: BlockquoteOptions = {}) {
  return union(
    onEnter === "leave" ? enter.handler(leaveQuote) : union(),
    defineNodes({
      blockquote: {
        content: "block+",
        group: "block",
        defining: true,
        parseDOM: [{ tag: "blockquote" }],
        toDOM: () => ["blockquote", 0],
      },
    }),
    toggleBlockquote.keymap,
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
