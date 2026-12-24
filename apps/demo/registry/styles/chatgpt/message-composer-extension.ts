// chatgpt's copy of registry/message-composer-extension.ts, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
import { type CodeBlockOptions, codeBlock } from "@editor-components/code-block";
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
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { italic } from "@editor-components/extensions/italic";
import { link } from "@editor-components/extensions/link";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";
import { selectionSync } from "@editor-components/extensions/selection-sync";
import { strike } from "@editor-components/extensions/strike";
import { underline } from "@editor-components/extensions/underline";
import { emoji } from "@editor-components/emoji";
import type { MentionsOptions } from "@editor-components/mentions";
import { mentions } from "@editor-components/mentions/react";
import { editorText } from "@/registry/styles/chatgpt/editor-text";

/** A block a message can hold beyond paragraphs: lists, quotes, code blocks, headings and dividers. */
export type MessageBlock = "list" | "quote" | "code" | "heading" | "divider";

export interface MessageOptions {
  /** Options for `mentions`: more kinds (`channel`), what Backspace after one does. */
  mentions?: MentionsOptions | undefined;
  /**
   * The blocks it holds, beyond paragraphs: lists, quotes and code by default. A block left out isn't
   * in the schema, so neither its Markdown shortcut (`- `, `> `, ```` ``` ````, `# `, `---`) nor its `/` item
   * is there, and pasted ones come in as paragraphs. Give `messageView` the same options, so a sent
   * message is drawn with the blocks it was written with.
   */
  blocks?: readonly MessageBlock[] | undefined;
  /** Options for its code blocks (`codeBlock`). */
  code?: CodeBlockOptions | undefined;
  /**
   * The keys out of a code block, which a box wants, as its line key (Enter, or Shift+Enter where
   * Enter sends) is a new line in one: `codeBlock.exitOnTripleEnter()`, `codeBlock.exitOnClosingFence()` or
   * `codeBlock.exitOnArrowDown()`. Default the first and the last, as most editors.
   */
  leaveCode?: Extension | undefined;
  /** Options for `history`: where an undo event starts, at each word (`history.split.word`). */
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
  mentions: mentionOptions,
  blocks = ["list", "quote", "code"],
  code: codeBlockOptions,
  leaveCode = union(codeBlock.exitOnTripleEnter(), codeBlock.exitOnArrowDown()),
  history: historyOptions,
  tableText,
  inlineSyntax = "markdown",
}: MessageOptions = {}) {
  const chat = inlineSyntax === "chat";
  return union(
    editorText,
    doc(),
    paragraph(),
    blocks.includes("list") ? list() : union(),
    blocks.includes("quote") ? blockquote() : union(),
    blocks.includes("code") ? union(codeBlock(codeBlockOptions), leaveCode) : union(),
    blocks.includes("heading") ? heading({ levels: 3 }) : union(),
    blocks.includes("divider") ? horizontalRule() : union(),
    hardBreak(),
    bold({ delimiters: chat ? ["**", "*"] : ["**"] }),
    italic({ delimiters: chat ? ["_"] : ["*", "_"] }),
    underline(),
    strike(),
    code(),
    link(),
    emoji(),
    mentions(mentionOptions),
    // Copied out a line per block, as Shift+Enter makes them; a pasted table, with no tables, as `tableText`.
    clipboard({ plainText: "lines", tableText }),
    history(historyOptions),
    selectionSync(),
    // A cursor before a code block that starts the message.
    gapCursor(),
    baseKeymap(),
  );
}
