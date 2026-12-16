import { type CodeBlockOptions, defineCodeBlock, leaveCodeOnArrowDown, leaveCodeOnTripleEnter } from "@editor-components/code-block";
import { type Extension, union } from "@editor-components/core";
import { defineBaseKeymap } from "@editor-components/extensions/base-keymap";
import { defineBlockquote } from "@editor-components/extensions/blockquote";
import { defineBold } from "@editor-components/extensions/bold";
import { defineClipboard, type TableText } from "@editor-components/extensions/clipboard";
import { defineCode } from "@editor-components/extensions/code";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineGapCursor } from "@editor-components/extensions/gap-cursor";
import { defineHardBreak } from "@editor-components/extensions/hard-break";
import { defineHeading } from "@editor-components/extensions/heading";
import { defineHistory, type HistoryOptions } from "@editor-components/extensions/history";
import { defineItalic } from "@editor-components/extensions/italic";
import { defineLink } from "@editor-components/extensions/link";
import { defineList } from "@editor-components/extensions/list";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineSelectionSync } from "@editor-components/extensions/selection-sync";
import { defineStrike } from "@editor-components/extensions/strike";
import { defineText } from "@editor-components/extensions/text";
import { defineUnderline } from "@editor-components/extensions/underline";
import { defineEmoji } from "@editor-components/emoji";
import { defineMentions, type MentionsOptions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";

/** A block a message can hold beyond paragraphs: lists, quotes, code blocks and headings. */
export type MessageBlock = "list" | "quote" | "code" | "heading";

export interface MessageOptions {
  /** Options for `defineMentions`: more kinds (`channel`), what Backspace after one does. */
  mentions?: MentionsOptions | undefined;
  /**
   * The blocks it holds, beyond paragraphs: lists, quotes and code by default. A block left out isn't
   * in the schema, so neither its Markdown shortcut (`- `, `> `, ```` ``` ````, `# `) nor its `/` item
   * is there, and pasted ones come in as paragraphs.
   */
  blocks?: readonly MessageBlock[] | undefined;
  /** Options for its code blocks (`defineCodeBlock`). */
  code?: CodeBlockOptions | undefined;
  /**
   * The keys out of a code block, which a box wants, as its line key (Enter, or Shift+Enter where
   * Enter sends) is a new line in one: `leaveCodeOnTripleEnter()`, `leaveCodeOnClosingFence()` or
   * `leaveCodeOnArrowDown()`. Default the first and the last, as most editors.
   */
  leaveCode?: Extension<never, never> | undefined;
  /** Options for `defineHistory`: what one undo takes back, a word (`undoGrouping.word`) or a burst of edits (`undoGrouping.burst`). */
  history?: HistoryOptions | undefined;
  /** How a pasted table comes in where the schema has no tables: a Markdown table (the default), or tab-separated `"lines"`. */
  tableText?: TableText | undefined;
  /**
   * What typed around text formats it: Markdown's (the default), `**bold**` and `*italic*` or
   * `_italic_`; or `"chat"`, as chat apps write it, `*bold*` and `_italic_`. `~strike~` and `` `code` `` either way.
   */
  inlineSyntax?: "markdown" | "chat" | undefined;
}

/**
 * A message's text: the page's blocks, fewer of them (no tables or to-dos), with mentions
 * and `:shortcode:` emoji. The `@`, `/` and `:` menus add their own completions. Put it beside
 * `defineComposer()`, whose keys send: Enter sends and Shift+Enter starts a line, unless a key
 * behaviour beside it moves them: `union(defineComposer(), sendOnModEnter(), newLineOnEnter(), defineMessage())`.
 */
export function defineMessage({
  mentions,
  blocks = ["list", "quote", "code"],
  code,
  leaveCode = union(leaveCodeOnTripleEnter(), leaveCodeOnArrowDown()),
  history,
  tableText,
  inlineSyntax = "markdown",
}: MessageOptions = {}) {
  const chat = inlineSyntax === "chat";
  return union(
    defineDoc(),
    defineText(),
    defineParagraph(),
    blocks.includes("list") ? defineList() : union(),
    blocks.includes("quote") ? defineBlockquote() : union(),
    blocks.includes("code") ? union(defineCodeBlock(code), leaveCode) : union(),
    blocks.includes("heading") ? defineHeading({ levels: 3 }) : union(),
    defineHardBreak(),
    defineBold({ delimiters: chat ? ["**", "*"] : ["**"] }),
    defineItalic({ delimiters: chat ? ["_"] : ["*", "_"] }),
    defineUnderline(),
    defineStrike(),
    defineCode(),
    defineLink(),
    defineEmoji(),
    defineMentions(mentions),
    defineMentionViews(),
    // Copied out a line per block, as Shift+Enter makes them; a pasted table, with no tables, as `tableText`.
    defineClipboard({ plainText: "lines", tableText }),
    defineHistory(history),
    defineSelectionSync(),
    // A cursor before a code block that starts the message.
    defineGapCursor(),
    defineBaseKeymap(),
  );
}
