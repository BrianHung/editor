import { union } from "@editor-components/core";
import { defineBaseKeymap } from "../base-keymap";
import { defineBlockActions } from "../block-actions";
import { defineBlockKeys } from "../block-keys";
import { defineBlockquote } from "../blockquote";
import { defineBold } from "../bold";
import { defineChecklist } from "../checklist";
import { defineClickBelow } from "../click-below";
import { defineCode } from "../code";
import { defineCodeBlock } from "../code-block";
import { defineColor } from "../color";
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

/**
 * Every block and mark in this package, with their keys and input rules, the keys that move and
 * duplicate blocks, the gap cursor, and a click below the last block to keep writing. Alignment (`defineTextAlign`) and a trailing paragraph (`defineTrailingNode`) are
 * opt-in, and tables are in `@editor-components/table`. Pick individual extensions instead for a smaller editor.
 */
export function defineBasicExtension() {
  return union(
    defineDoc(),
    defineText(),
    defineParagraph(),
    defineHeading(),
    defineList(),
    defineToggleList(),
    defineToggleHeading(),
    defineChecklist(),
    defineBlockquote({ trigger: '"' }),
    defineCodeBlock(),
    defineHorizontalRule(),
    defineHardBreak(),
    defineBold(),
    defineItalic(),
    defineUnderline(),
    defineStrike(),
    defineCode(),
    defineSubscript(),
    defineSuperscript(),
    defineColor(),
    defineLink(),
    defineHistory(),
    defineSelectionSync(),
    defineBlockKeys(),
    defineBlockActions(),
    defineInactiveSelection(),
    defineGapCursor(),
    defineClickBelow(),
    defineBaseKeymap(),
  );
}
