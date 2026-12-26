import type { NodeSpec } from "prosemirror-model";
import { Command, Prec, toggleWrap, enter, inputRule, isActive, nodeSpecs, type Extension, insertParagraph, isInCode, sameFor } from "@editor-components/core";
import { blockType, turnInto, turnIntoRule } from "../block-types";
import { wrappingInputRule } from "prosemirror-inputrules";
import { nodeType } from "../utils/schema";
import { markdownRule } from "@editor-components/markdown/rules";

const toggleBlockquote = Command.define({
  name: "toggleBlockquote",
  keys: ["Mod-Shift-9"],
  prec: Prec.default,
  fallback: toggleWrap("blockquote"),
});

/**
 * Enter in a quote's last line: a text block after the quote, taking the text after the cursor, for
 * a quote written as one block (Shift-Enter breaking its lines). At a line's start, and on an empty
 * line, Enter is left its own: a line above, and leaving the quote.
 */
const leaveQuote: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if ($from.depth < 2 || !$from.sameParent($to) || $from.parentOffset === 0 || isInCode($from)) return false;
  const quote = $from.node(-1);
  if (quote.type.name !== "blockquote" || $from.index(-1) !== quote.childCount - 1) return false;
  const rest = $to.parent.content.cut($to.parentOffset);
  return insertParagraph($from.after(-1), { content: rest })(state, dispatch && ((tr) => dispatch(tr.delete($from.pos, $from.end()))));
};

/** The selected blocks in a quote, from any block: what "Turn into" and its trigger run. */
const turnIntoQuote = turnInto(toggleBlockquote, { into: "blockquote", children: true });

/** What typed at a line's start makes a quote. */
const quotePattern = (trigger: ">" | '"') => (trigger === ">" ? /^\s*>\s$/ : /^["“”]\s$/);

/** Options for `blockquote`. */
export interface BlockquoteOptions {
  /** What typing makes a quote: Markdown's `> ` by default, or `" ` where `> ` makes a toggle list. */
  trigger?: ">" | '"' | undefined;
  /**
   * What Enter does in a quote: `"continue"` (the default), a new line in the quote until one is left
   * empty, which leaves it, as Markdown quotes; or `"exit"`, the next block after the
   * quote, for a quote written as one block whose lines Shift+Enter breaks (`blockquote.exit`).
   */
  enter?: "continue" | "exit" | undefined;
}

// One object for every call, so adding the feature twice adds one spec.
const blockquoteSpecs = {
  blockquote: {
    content: "block+",
    group: "block",
    defining: true,
    parseDOM: [{ tag: "blockquote" }],
    toDOM: () => ["blockquote", 0],
  },
} satisfies Record<string, NodeSpec>;

// Made once for each set of options, so the feature added twice adds the same parts.
const blockquoteParts = sameFor(
  (trigger: Exclude<BlockquoteOptions["trigger"], undefined>, onEnter: Exclude<BlockquoteOptions["enter"], undefined>): Extension => [
    onEnter === "exit" ? enter.handler.of(leaveQuote) : [],
    nodeSpecs.of(blockquoteSpecs),
    toggleBlockquote.keyBinding,
    inputRule.compute([], ({ schema }) => wrappingInputRule(quotePattern(trigger), nodeType(schema, "blockquote"))),
    turnIntoRule(quotePattern(trigger), () => turnIntoQuote),
    blockType.of({
      id: "quote",
      title: "Quote",
      description: "Capture a quote.",
      group: "block",
      keywords: ["blockquote"],
      icon: "quote",
      markdown: trigger,
      command: toggleBlockquote,
      node: "blockquote",
      turnInto: turnIntoQuote,
      active: (state) => isActive(state, "blockquote"),
    }),
    blockquote.markdown,
  ],
);

/** A quote: `> ` as you type (or `" `), ⌘⇧9, `blockquote.toggle`, and Enter as `enter` says. */
export function blockquote({ trigger = ">", enter: onEnter = "continue" }: BlockquoteOptions = {}): Extension {
  return blockquoteParts(trigger, onEnter);
}

/** Quotes as `> `. */
blockquote.markdown = markdownRule.of({
  nodes: { blockquote: (state, node) => state.wrapBlock("> ", null, node, () => state.renderContent(node)) },
  tokens: { blockquote: { block: "blockquote" } },
});

/** Enter on an empty line of a quote: the line leaves the quote. */
blockquote.exit = leaveQuote;

/** Wrap the selection in a quote, or lift it out of one: ⌘⇧9. Move it with `blockquote.toggle.keys(keys)`. */
blockquote.toggle = toggleBlockquote;
