import { enter, inputRule, isActive, nodeSpecs, union } from "@editor-components/core";
import { blockType, turnInto } from "../block-types";
import { wrappingInputRule } from "prosemirror-inputrules";
import { nodeType } from "../utils/schema";
import { markdownRules } from "@editor-components/markdown/rules";
import { toggleBlockquote, leaveQuote } from "./commands";

/** Options for `blockquote`. */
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

/** A quote: `> ` as you type (or `" `), ⌘⇧9, `toggleBlockquote`, and Enter as `enter` says. */
export function blockquote({ trigger = ">", enter: onEnter = "continue" }: BlockquoteOptions = {}) {
  return union(
    onEnter === "leave" ? enter.handler(leaveQuote) : union(),
    nodeSpecs.of({
      blockquote: {
        content: "block+",
        group: "block",
        defining: true,
        parseDOM: [{ tag: "blockquote" }],
        toDOM: () => ["blockquote", 0],
      },
    }),
    toggleBlockquote.keymap,
    inputRule.of(({ schema }) => wrappingInputRule(trigger === ">" ? /^\s*>\s$/ : /^["“”]\s$/, nodeType(schema, "blockquote"))),
    blockType.of({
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
    blockquote.markdown,
  );
}

/** Quotes as `> `. */
blockquote.markdown = markdownRules.of({
  nodes: { blockquote: (state, node) => state.wrapBlock("> ", null, node, () => state.renderContent(node)) },
  tokens: { blockquote: { block: "blockquote" } },
});
