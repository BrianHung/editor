import { union } from "@editor-components/core";
import { defineBaseKeymap } from "../base-keymap";
import { defineBlockActions } from "../block-actions";
import { type BlockKeysOptions, defineBlockKeys } from "../block-keys";
import { defineBlockquote } from "../blockquote";
import { defineBold } from "../bold";
import { defineChecklist } from "../checklist";
import { defineClickBelow } from "../click-below";
import { type ClipboardOptions, defineClipboard } from "../clipboard";
import { defineCode } from "../code";
import { type CodeBlockOptions, defineCodeBlock } from "@editor-components/code-block";
import { type ColorOptions, defineColor } from "../color";
import { defineDoc } from "../doc";
import { defineDropIndicator } from "../drop-indicator";
import { defineFlatList } from "../flat-list";
import { defineGapCursor } from "../gap-cursor";
import { defineHardBreak } from "../hard-break";
import { defineHeading } from "../heading";
import { defineHistory } from "../history";
import { defineHorizontalRule } from "../horizontal-rule";
import { defineImeSpan } from "../ime-span";
import { defineInactiveSelection } from "../inactive-selection";
import { defineItalic } from "../italic";
import { defineLink } from "../link";
import { defineList } from "../list";
import { defineParagraph } from "../paragraph";
import { defineSelectionSync } from "../selection-sync";
import { defineStrike } from "../strike";
import { defineSubscript } from "../subscript";
import { defineSuperscript } from "../superscript";
import { defineText } from "../text";
import { defineToggleHeading } from "../toggle-heading";
import { defineToggleList } from "../toggle-list";
import { defineUnderline } from "../underline";

/** Options for `defineBasicExtension`. */
export interface BasicExtensionOptions {
  /**
   * What typing makes a quote: `" ` (the default, with `> ` making a toggle list), or `> `, as
   * Markdown has it (toggle lists are then made with `toggleToggleList()` only).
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
