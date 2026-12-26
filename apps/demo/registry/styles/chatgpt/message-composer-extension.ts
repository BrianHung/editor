// chatgpt's copy of registry/message-composer-extension.ts, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
import { basicSetup } from "@editor-components/basic";
import { type CodeBlockOptions, codeBlock } from "@editor-components/code-block";
import type { Extension } from "@editor-components/core";
import type { TableText } from "@editor-components/extensions/clipboard";
import type { HistoryOptions } from "@editor-components/extensions/history";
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
 * behaviour beside it moves them: `[composer(), sendOnModEnter(), newLineOnEnter(), message()]`.
 */
export function message({
  mentions: mentionOptions,
  blocks = ["list", "quote", "code"],
  code: codeBlockOptions,
  leaveCode = [codeBlock.exitOnTripleEnter(), codeBlock.exitOnArrowDown()],
  history: historyOptions,
  tableText,
  inlineSyntax = "markdown",
}: MessageOptions = {}) {
  const chat = inlineSyntax === "chat";
  return [
    editorText,
    // basicSetup's features a message has: its blocks, marks, links, clipboard and history.
    basicSetup({
      list: blocks.includes("list") ? undefined : false,
      blockquote: blocks.includes("quote") ? { trigger: ">" } : false,
      codeBlock: blocks.includes("code") ? (codeBlockOptions ?? {}) : false,
      heading: blocks.includes("heading") ? { levels: 3 } : false,
      horizontalRule: blocks.includes("divider") ? undefined : false,
      bold: { delimiters: chat ? ["**", "*"] : ["**"] },
      italic: { delimiters: chat ? ["_"] : ["*", "_"] },
      // Copied out a line per block, as Shift+Enter makes them; a pasted table, with no tables, as `tableText`.
      clipboard: { plainText: "lines", tableText },
      history: historyOptions,
      // No to-dos, toggles, colors, block moves or page behaviours in a message.
      collapsibleList: false,
      checklist: false,
      collapsibleHeading: false,
      subscript: false,
      superscript: false,
      color: false,
      blockKeys: false,
      blockActions: false,
      inactiveSelection: false,
      compositionSpan: false,
      dropIndicator: false,
      clickBelow: false,
    }),
    blocks.includes("code") ? leaveCode : [],
    emoji(),
    mentions(mentionOptions),
  ];
}
