import { union } from "@editor-components/core";
import { defineBaseKeymap } from "../base-keymap";
import { defineBlockActions } from "../block-actions";
import { type BlockKeysOptions, defineBlockKeys } from "../block-keys";
import { defineBlockquote } from "../blockquote";
import { defineBold } from "../bold";
import { defineChecklist } from "../checklist";
import { defineClickBelow } from "../click-below";
import { defineCode } from "../code";
import { type CodeBlockOptions, defineCodeBlock } from "../code-block";
import { type ColorOptions, defineColor } from "../color";
import { defineDoc } from "../doc";
import { defineGapCursor } from "../gap-cursor";
import { defineHardBreak } from "../hard-break";
import { defineHeading } from "../heading";
import { defineHistory } from "../history";
import { defineHorizontalRule } from "../horizontal-rule";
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
   * What `> ` makes as you type: a toggle list (the default, with `" ` making a quote), or a quote,
   * as Markdown has it (toggle lists are then made with `toggleToggleList()` only).
   */
  quote?: '"' | ">";
  /** Options for `defineCodeBlock`: its default language, and whether blank lines at its end leave it. */
  codeBlock?: CodeBlockOptions;
  /** Options for `defineBlockKeys`: whether the first block's heading stays one on Backspace, and whether Tab nests a block in the one above. */
  blockKeys?: BlockKeysOptions;
  /** Options for `defineColor`: how a color's value becomes CSS, and which blocks take colors. */
  color?: ColorOptions;
}

/**
 * Every block and mark in this package, with their keys and input rules, the keys that move and
 * duplicate blocks, the gap cursor, and a click below the last block to keep writing. Alignment (`defineTextAlign`) and a trailing paragraph (`defineTrailingNode`) are
 * opt-in, and tables are in `@editor-components/table`. Pick individual extensions instead for a smaller editor.
 */
export function defineBasicExtension({ quote = '"', codeBlock, blockKeys, color }: BasicExtensionOptions = {}) {
  return union(
    defineDoc(),
    defineText(),
    defineParagraph(),
    defineHeading(),
    defineList(),
    defineToggleList({ inputRule: quote === '"' }),
    defineToggleHeading(),
    defineChecklist(),
    defineBlockquote({ trigger: quote }),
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
    defineHistory(),
    defineSelectionSync(),
    defineBlockKeys(blockKeys),
    defineBlockActions(),
    defineInactiveSelection(),
    defineGapCursor(),
    defineClickBelow(),
    defineBaseKeymap(),
  );
}
