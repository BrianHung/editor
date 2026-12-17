import { type CodeBlockOptions, codeBlock, leaveCodeOnArrowDown, leaveCodeOnTripleEnter } from "@editor-components/code-block";
import { type Extension, union } from "@editor-components/core";
import { baseKeymap } from "@editor-components/extensions/base-keymap";
import { blockquote } from "@editor-components/extensions/blockquote";
import { bold } from "@editor-components/extensions/bold";
import { clipboard, type TableText } from "@editor-components/extensions/clipboard";
import { code } from "@editor-components/extensions/code";
import { doc } from "@editor-components/extensions/doc";
import { gapCursor } from "@editor-components/extensions/gap-cursor";
import { hardBreak } from "@editor-components/extensions/hard-break";
import { heading } from "@editor-components/extensions/heading";
import { history, type HistoryOptions } from "@editor-components/extensions/history";
import { italic } from "@editor-components/extensions/italic";
import { link } from "@editor-components/extensions/link";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";
import { selectionSync } from "@editor-components/extensions/selection-sync";
import { strike } from "@editor-components/extensions/strike";
import { defineText } from "@editor-components/extensions/text";
import { underline } from "@editor-components/extensions/underline";
import { emoji } from "@editor-components/emoji";
import { mentions, type MentionsOptions } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";

/** A block a message can hold beyond paragraphs: lists, quotes, code blocks and headings. */
export type MessageBlock = "list" | "quote" | "code" | "heading";

export interface MessageOptions {
  /** Options for `mentions`: more kinds (`channel`), what Backspace after one does. */
  mentions?: MentionsOptions | undefined;
  /**
   * The blocks it holds, beyond paragraphs: lists, quotes and code by default. A block left out isn't
   * in the schema, so neither its Markdown shortcut (`- `, `> `, ```` ``` ````, `# `) nor its `/` item
   * is there, and pasted ones come in as paragraphs.
   */
  blocks?: readonly MessageBlock[] | undefined;
  /** Options for its code blocks (`codeBlock`). */
  code?: CodeBlockOptions | undefined;
  /**
   * The keys out of a code block, which a box wants, as its line key (Enter, or Shift+Enter where
   * Enter sends) is a new line in one: `leaveCodeOnTripleEnter()`, `leaveCodeOnClosingFence()` or
   * `leaveCodeOnArrowDown()`. Default the first and the last, as most editors.
   */
  leaveCode?: Extension | undefined;
  /** Options for `history`: what one undo takes back, a word (`undoGrouping.word`) or a burst of edits (`undoGrouping.burst`). */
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
 * `composer()`, whose keys send: Enter sends and Shift+Enter starts a line, unless a key
 * behaviour beside it moves them: `union(composer(), sendOnModEnter(), newLineOnEnter(), message())`.
 */
export function message({
  mentions: mentionItems,
  blocks = ["list", "quote", "code"],
  code: source,
  leaveCode = union(leaveCodeOnTripleEnter(), leaveCodeOnArrowDown()),
  history: historyOption,
  tableText,
  inlineSyntax = "markdown",
}: MessageOptions = {}) {
  const chat = inlineSyntax === "chat";
  return union(
    doc(),
    defineText(),
    paragraph(),
    blocks.includes("list") ? list() : union(),
    blocks.includes("quote") ? blockquote() : union(),
    blocks.includes("code") ? union(codeBlock(source), leaveCode) : union(),
    blocks.includes("heading") ? heading({ levels: 3 }) : union(),
    hardBreak(),
    bold({ delimiters: chat ? ["**", "*"] : ["**"] }),
    italic({ delimiters: chat ? ["_"] : ["*", "_"] }),
    underline(),
    strike(),
    code(),
    link(),
    emoji(),
    mentions(mentionItems),
    defineMentionViews(),
    // Copied out a line per block, as Shift+Enter makes them; a pasted table, with no tables, as `tableText`.
    clipboard({ plainText: "lines", tableText }),
    history(historyOption),
    selectionSync(),
    // A cursor before a code block that starts the message.
    gapCursor(),
    baseKeymap(),
  );
}
