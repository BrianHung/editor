import { type Extension, type MarksOf, type NodesOf, union } from "@editor-components/core";
import { defineBaseKeymap } from "@editor-components/extensions/base-keymap";
import { defineBlockActions } from "@editor-components/extensions/block-actions";
import { type BlockKeysOptions, defineBlockKeys } from "@editor-components/extensions/block-keys";
import { defineBlockquote } from "@editor-components/extensions/blockquote";
import { defineBold } from "@editor-components/extensions/bold";
import { defineChecklist } from "@editor-components/extensions/checklist";
import { defineClickBelow } from "@editor-components/extensions/click-below";
import { type ClipboardOptions, defineClipboard } from "@editor-components/extensions/clipboard";
import { defineCode } from "@editor-components/extensions/code";
import { type CodeBlockOptions, defineCodeBlock } from "@editor-components/code-block";
import { type ColorOptions, defineColor } from "@editor-components/extensions/color";
import { defineDoc } from "@editor-components/extensions/doc";
import { defineDropIndicator } from "@editor-components/extensions/drop-indicator";
import { defineFlatList } from "@editor-components/extensions/flat-list";
import { defineGapCursor } from "@editor-components/extensions/gap-cursor";
import { defineHardBreak } from "@editor-components/extensions/hard-break";
import { defineHeading } from "@editor-components/extensions/heading";
import { defineHistory, type HistoryOptions } from "@editor-components/extensions/history";
import { defineHorizontalRule } from "@editor-components/extensions/horizontal-rule";
import { defineCompositionSpan } from "@editor-components/extensions/composition-span";
import { defineInactiveSelection } from "@editor-components/extensions/inactive-selection";
import { defineItalic } from "@editor-components/extensions/italic";
import { defineLink } from "@editor-components/extensions/link";
import { defineList } from "@editor-components/extensions/list";
import { defineParagraph } from "@editor-components/extensions/paragraph";
import { defineSelectionSync } from "@editor-components/extensions/selection-sync";
import { defineStrike } from "@editor-components/extensions/strike";
import { defineSubscript } from "@editor-components/extensions/subscript";
import { defineSuperscript } from "@editor-components/extensions/superscript";
import { defineText } from "@editor-components/extensions/text";
import { defineToggleHeading } from "@editor-components/extensions/toggle-heading";
import { defineToggleList } from "@editor-components/extensions/toggle-list";
import { defineUnderline } from "@editor-components/extensions/underline";

/** Options for `defineBasicExtension`. */
export interface BasicExtensionOptions {
  /**
   * What typing makes a quote: `" ` (the default, with `> ` making a toggle list), or `> `, as
   * Markdown has it (toggle lists are then made with `toggleToggleList` only).
   */
  quoteTrigger?: '"' | ">" | undefined;
  /** What Enter does in a quote: a new line in it until an empty one (`"continue"`, the default), or the next block after it (`"leave"`). */
  quoteEnter?: "continue" | "leave" | undefined;
  /** Options for `defineCodeBlock`: its default language, and whether blank lines at its end leave it. */
  codeBlock?: CodeBlockOptions | undefined;
  /** Options for `defineBlockKeys`: whether the first block's heading stays one on Backspace, and whether Tab nests a block in the one above. */
  blockKeys?: BlockKeysOptions | undefined;
  /** Options for `defineColor`: how a color's value becomes CSS, which blocks take colors, and what pasted colors become. */
  color?: ColorOptions | undefined;
  /** Options for `defineClipboard`: how copied HTML writes colors, how copied plain text breaks blocks, and how a table pasted with no tables comes in. */
  clipboard?: ClipboardOptions | undefined;
  /**
   * Which lists: `"nested"` (the default), ProseMirror's own list schema with to-dos and toggle
   * lists of their own (`defineList`, `defineChecklist`, `defineToggleList`), or `"flat"`, one
   * `list` node per item of any kind (`defineFlatList`). A document's schema is fixed, so this is
   * chosen per editor; content moves between the two as HTML or Markdown.
   */
  lists?: "nested" | "flat" | undefined;
  /** Options for `defineHistory`: how many steps it keeps, and what one undo takes back (`group`). */
  history?: HistoryOptions | undefined;
}

const blocksBeforeLists = () => union(defineDoc(), defineText(), defineParagraph(), defineHeading());
/** What comes after the lists, in this order, which is the schema's. */
const rest = ({ quoteTrigger = '"', quoteEnter, codeBlock, blockKeys, color, clipboard, history }: Omit<BasicExtensionOptions, "lists">) =>
  union(
    defineToggleHeading(),
    defineBlockquote({ trigger: quoteTrigger, enter: quoteEnter }),
    defineCodeBlock(codeBlock),
    defineHorizontalRule(),
    defineHardBreak(),
    defineBold(),
    defineItalic(),
    defineUnderline(),
    defineStrike(),
    defineCode(),
    defineSubscript(),
    defineSuperscript(),
    defineColor(color),
    defineLink(),
    defineClipboard(clipboard),
    defineHistory(history),
    defineSelectionSync(),
    defineBlockKeys(blockKeys),
    defineBlockActions(),
    defineInactiveSelection(),
    defineCompositionSpan(),
    defineGapCursor(),
    defineDropIndicator(),
    defineClickBelow(),
    defineBaseKeymap(),
  );
const flatLists = (toggleTrigger: ">" | null) => defineFlatList({ toggleTrigger });
const nestedLists = (toggleTrigger: ">" | null) => union(defineList(), defineToggleList({ trigger: toggleTrigger }), defineChecklist());

type Parts<Lists> =
  | ReturnType<typeof blocksBeforeLists>
  | ReturnType<typeof rest>
  | (Lists extends "flat" ? ReturnType<typeof flatLists> : ReturnType<typeof nestedLists>);

/** `defineBasicExtension`'s extension: its nodes and marks, with those of the `lists` it was given. */
export type BasicExtension<Lists extends "nested" | "flat" = "nested" | "flat"> = Extension<NodesOf<Parts<Lists>>, MarksOf<Parts<Lists>>>;

/**
 * The blocks, marks, keys and input rules of a basic editor, with code blocks, block moves, the gap
 * cursor, the drop indicator and copy and paste with Word, Google Docs and Notion. Callouts,
 * alignment, a trailing paragraph, placeholders, focus mode, typography and Markdown paste are
 * opt-in.
 */
export function defineBasicExtension(options: BasicExtensionOptions & { lists: "flat" }): BasicExtension<"flat">;
export function defineBasicExtension(options?: BasicExtensionOptions & { lists?: "nested" | undefined }): BasicExtension<"nested">;
export function defineBasicExtension(options?: BasicExtensionOptions): BasicExtension;
export function defineBasicExtension({
  quoteTrigger = '"',
  quoteEnter,
  codeBlock,
  blockKeys,
  color,
  clipboard,
  history,
  lists = "nested",
}: BasicExtensionOptions = {}) {
  const toggleTrigger = quoteTrigger === ">" ? null : ">";
  return union(
    blocksBeforeLists(),
    lists === "flat" ? flatLists(toggleTrigger) : nestedLists(toggleTrigger),
    rest({ quoteTrigger, quoteEnter, codeBlock, blockKeys, color, clipboard, history }),
  );
}
