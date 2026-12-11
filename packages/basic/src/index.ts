import { union } from "@editor-components/core";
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
import { defineHistory } from "@editor-components/extensions/history";
import { defineHorizontalRule } from "@editor-components/extensions/horizontal-rule";
import { defineImeSpan } from "@editor-components/extensions/ime-span";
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
  quoteTrigger?: '"' | ">";
  /** Options for `defineCodeBlock`: its default language, and whether blank lines at its end leave it. */
  codeBlock?: CodeBlockOptions;
  /** Options for `defineBlockKeys`: whether the first block's heading stays one on Backspace, and whether Tab nests a block in the one above. */
  blockKeys?: BlockKeysOptions;
  /** Options for `defineColor`: how a color's value becomes CSS, which blocks take colors, and what pasted colors become. */
  color?: ColorOptions;
  /** Options for `defineClipboard`: how copied HTML writes colors. */
  clipboard?: ClipboardOptions;
  /**
   * Which lists: `"nested"` (the default), ProseMirror's own list schema with to-dos and toggle
   * lists of their own (`defineList`, `defineChecklist`, `defineToggleList`), or `"flat"`, one
   * `list` node per item of any kind (`defineFlatList`). A document's schema is fixed, so this is
   * chosen per editor; content moves between the two as HTML or Markdown.
   */
  lists?: "nested" | "flat";
}

/**
 * The blocks and marks of this package with their keys and input rules, code blocks from
 * `@editor-components/code-block`, the keys that move and duplicate blocks, the gap cursor, where a
 * drag will drop, a click below the last block to keep writing, and copy and paste with Word, Google
 * Docs and Notion. Callouts (`defineCallout`), alignment
 * (`defineTextAlign`), a trailing paragraph (`defineTrailingNode`), placeholders, focus mode,
 * typography and Markdown paste are opt-in, and tables are in `@editor-components/table`. Pick
 * individual extensions instead for a smaller editor.
 */
export function defineBasicExtension({ quoteTrigger = '"', codeBlock, blockKeys, color, clipboard, lists = "nested" }: BasicExtensionOptions = {}) {
  const toggleTrigger = quoteTrigger === ">" ? null : ">";
  return union(
    defineDoc(),
    defineText(),
    defineParagraph(),
    defineHeading(),
    lists === "flat" ? defineFlatList({ toggleTrigger }) : union(defineList(), defineToggleList({ trigger: toggleTrigger }), defineChecklist()),
    defineToggleHeading(),
    defineBlockquote({ trigger: quoteTrigger }),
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
    defineHistory(),
    defineSelectionSync(),
    defineBlockKeys(blockKeys),
    defineBlockActions(),
    defineInactiveSelection(),
    defineImeSpan(),
    defineGapCursor(),
    defineDropIndicator(),
    defineClickBelow(),
    defineBaseKeymap(),
  );
}
