import { Priority, union, withPriority } from "@editor-components/core";
import { defineBaseKeymap } from "../base-keymap";
import { defineBlockKeys } from "../block-keys";
import { defineBlockquote } from "../blockquote";
import { defineBold } from "../bold";
import { defineChecklist } from "../checklist";
import { defineCode } from "../code";
import { defineCodeBlock } from "../code-block";
import { defineDoc } from "../doc";
import { defineHardBreak } from "../hard-break";
import { defineHeading } from "../heading";
import { defineHistory } from "../history";
import { defineHorizontalRule } from "../horizontal-rule";
import { defineItalic } from "../italic";
import { defineLink } from "../link";
import { defineList } from "../list";
import { defineParagraph } from "../paragraph";
import { defineSelectionSync } from "../selection-sync";
import { defineStrike } from "../strike";
import { defineTable } from "../table";
import { defineText } from "../text";
import { defineToggleList } from "../toggle-list";
import { defineUnderline } from "../underline";

/**
 * A Notion-like page in one call: every block and mark here, with Notion's keys. Pick from the
 * individual extensions instead for anything smaller (a message box has no headings or tables).
 */
export function defineBasicExtension() {
  return union(
    defineDoc(),
    defineText(),
    defineParagraph(),
    defineHeading(),
    defineList(),
    defineToggleList(),
    defineChecklist(),
    defineBlockquote({ trigger: '"' }),
    defineCodeBlock(),
    defineHorizontalRule(),
    defineHardBreak(),
    // Before lists, so Tab in a table moves between cells rather than nesting.
    withPriority(defineTable(), Priority.high),
    defineBold(),
    defineItalic(),
    defineUnderline(),
    defineStrike(),
    defineCode(),
    defineLink(),
    defineHistory(),
    defineSelectionSync(),
    defineBlockKeys(),
    defineBaseKeymap(),
  );
}
