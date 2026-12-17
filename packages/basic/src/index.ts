import { type Extension, type MarksOf, type NodesOf, union } from "@editor-components/core";
import { baseKeymap } from "@editor-components/extensions/base-keymap";
import { blockActions } from "@editor-components/extensions/block-actions";
import { type BlockKeysOptions, blockKeys } from "@editor-components/extensions/block-keys";
import { type BlockquoteOptions, blockquote } from "@editor-components/extensions/blockquote";
import { bold } from "@editor-components/extensions/bold";
import { checklist } from "@editor-components/extensions/checklist";
import { clickBelow } from "@editor-components/extensions/click-below";
import { type ClipboardOptions, clipboard } from "@editor-components/extensions/clipboard";
import { code } from "@editor-components/extensions/code";
import { type CodeBlockOptions, codeBlock } from "@editor-components/code-block";
import { type ColorOptions, color } from "@editor-components/extensions/color";
import { doc } from "@editor-components/extensions/doc";
import { dropIndicator } from "@editor-components/extensions/drop-indicator";
import { flatList } from "@editor-components/extensions/flat-list";
import { gapCursor } from "@editor-components/extensions/gap-cursor";
import { hardBreak } from "@editor-components/extensions/hard-break";
import { heading } from "@editor-components/extensions/heading";
import { history, type HistoryOptions } from "@editor-components/extensions/history";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { compositionSpan } from "@editor-components/extensions/composition-span";
import { inactiveSelection } from "@editor-components/extensions/inactive-selection";
import { italic } from "@editor-components/extensions/italic";
import { link } from "@editor-components/extensions/link";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";
import { selectionSync } from "@editor-components/extensions/selection-sync";
import { strike } from "@editor-components/extensions/strike";
import { subscript } from "@editor-components/extensions/subscript";
import { superscript } from "@editor-components/extensions/superscript";
import { defineText } from "@editor-components/extensions/text";
import { collapsibleHeading } from "@editor-components/extensions/toggle-heading";
import { collapsibleList } from "@editor-components/extensions/toggle-list";
import { underline } from "@editor-components/extensions/underline";

/** Options for `basicSetup`. */
export interface BasicExtensionOptions {
  /**
   * Options for `blockquote`: what typing makes a quote, and what Enter does in one. Its
   * `trigger` here is `" ` by default, with `> ` making a toggle list; `">"` makes `> ` a quote, as
   * Markdown has it, and leaves toggle lists to `toggleToggleList`.
   */
  blockquote?: BlockquoteOptions | undefined;
  /** Options for `codeBlock`: its default language, and whether blank lines at its end leave it. */
  codeBlock?: CodeBlockOptions | undefined;
  /** Options for `blockKeys`: whether the first block's heading stays one on Backspace, and whether Tab nests a block in the one above. */
  blockKeys?: BlockKeysOptions | undefined;
  /** Options for `color`: how a color's value becomes CSS, which blocks take colors, and what pasted colors become. */
  color?: ColorOptions | undefined;
  /** Options for `clipboard`: how copied HTML writes colors, how copied plain text breaks blocks, and how a table pasted with no tables comes in. */
  clipboard?: ClipboardOptions | undefined;
  /**
   * Which lists: `"nested"` (the default), ProseMirror's own list schema with to-dos and toggle
   * lists of their own (`list`, `checklist`, `collapsibleList`), or `"flat"`, one
   * `list` node per item of any kind (`flatList`). A document's schema is fixed, so this is
   * chosen per editor; content moves between the two as HTML or Markdown.
   */
  lists?: "nested" | "flat" | undefined;
  /** Options for `history`: how many steps it keeps, and what one undo takes back (`group`). */
  history?: HistoryOptions | undefined;
}

const blocksBeforeLists = () => union(doc(), defineText(), paragraph(), heading());
/** What comes after the lists, in this order, which is the schema's. */
const rest = ({
  blockquote: blockquoteOption,
  codeBlock: codeBlockOption,
  blockKeys: blockKeysOption,
  color: colorValue,
  clipboard: clipboardData,
  history: historyOption,
}: Omit<BasicExtensionOptions, "lists">) =>
  union(
    collapsibleHeading(),
    blockquote(blockquoteOption),
    codeBlock(codeBlockOption),
    horizontalRule(),
    hardBreak(),
    bold(),
    italic(),
    underline(),
    strike(),
    code(),
    subscript(),
    superscript(),
    color(colorValue),
    link(),
    clipboard(clipboardData),
    history(historyOption),
    selectionSync(),
    blockKeys(blockKeysOption),
    blockActions(),
    inactiveSelection(),
    compositionSpan(),
    gapCursor(),
    dropIndicator(),
    clickBelow(),
    baseKeymap(),
  );
const flatLists = (toggleTrigger: ">" | null) => flatList({ toggleTrigger });
const nestedLists = (toggleTrigger: ">" | null) => union(list(), collapsibleList({ trigger: toggleTrigger }), checklist());

type Parts<Lists> =
  | ReturnType<typeof blocksBeforeLists>
  | ReturnType<typeof rest>
  | (Lists extends "flat" ? ReturnType<typeof flatLists> : ReturnType<typeof nestedLists>);

/** `basicSetup`'s extension: its nodes and marks, with those of the `lists` it was given. */
export type BasicExtension<Lists extends "nested" | "flat" = "nested" | "flat"> = Extension<NodesOf<Parts<Lists>>, MarksOf<Parts<Lists>>>;

/**
 * The blocks, marks, keys and input rules of a basic editor, with code blocks, block moves, the gap
 * cursor, the drop indicator and copy and paste with Word, Google Docs and Notion. Callouts,
 * alignment, a trailing paragraph, placeholders, focus mode, typography and Markdown paste are
 * opt-in.
 */
export function basicSetup(options: BasicExtensionOptions & { lists: "flat" }): BasicExtension<"flat">;
export function basicSetup(options?: BasicExtensionOptions & { lists?: "nested" | undefined }): BasicExtension<"nested">;
export function basicSetup(options?: BasicExtensionOptions): BasicExtension;
export function basicSetup({ blockquote, lists = "nested", ...options }: BasicExtensionOptions = {}) {
  const quote = { ...blockquote, trigger: blockquote?.trigger ?? '"' } satisfies BlockquoteOptions;
  const toggleTrigger = quote.trigger === ">" ? null : ">";
  return union(blocksBeforeLists(), lists === "flat" ? flatLists(toggleTrigger) : nestedLists(toggleTrigger), rest({ ...options, blockquote: quote }));
}
