import { type Extension, union } from "@editor-components/core";
import { baseKeymap } from "@editor-components/extensions/base-keymap";
import { blockActions } from "@editor-components/extensions/block-actions";
import { blockKeys } from "@editor-components/extensions/block-keys";
import { blockquote } from "@editor-components/extensions/blockquote";
import { bold } from "@editor-components/extensions/bold";
import { clickBelow } from "@editor-components/extensions/click-below";
import { clipboard } from "@editor-components/extensions/clipboard";
import { code } from "@editor-components/extensions/code";
import { codeBlock } from "@editor-components/code-block";
import { color } from "@editor-components/extensions/color";
import { doc } from "@editor-components/extensions/doc";
import { dropIndicator } from "@editor-components/extensions/drop-indicator";
import { gapCursor } from "@editor-components/extensions/gap-cursor";
import { hardBreak } from "@editor-components/extensions/hard-break";
import { heading } from "@editor-components/extensions/heading";
import { history } from "@editor-components/extensions/history";
import { horizontalRule } from "@editor-components/extensions/horizontal-rule";
import { compositionSpan } from "@editor-components/extensions/composition-span";
import { inactiveSelection } from "@editor-components/extensions/inactive-selection";
import { italic } from "@editor-components/extensions/italic";
import { link } from "@editor-components/extensions/link";
import { paragraph } from "@editor-components/extensions/paragraph";
import { selectionSync } from "@editor-components/extensions/selection-sync";
import { strike } from "@editor-components/extensions/strike";
import { subscript } from "@editor-components/extensions/subscript";
import { superscript } from "@editor-components/extensions/superscript";
import { collapsibleHeading } from "@editor-components/extensions/collapsible-heading";
import { underline } from "@editor-components/extensions/underline";
import { flatList } from "@editor-components/extensions/flat-list";

/** `basicSetup` with flat lists: one `list` node per item, of any kind. */
export function flatListSetup(): Extension {
  return union(
    doc(),
    paragraph(),
    heading(),
    flatList(),
    collapsibleHeading(),
    blockquote({ trigger: '"' }),
    codeBlock(),
    horizontalRule(),
    hardBreak(),
    bold(),
    italic(),
    underline(),
    strike(),
    code(),
    subscript(),
    superscript(),
    color(),
    link(),
    clipboard(),
    history(),
    selectionSync(),
    blockKeys(),
    blockActions(),
    inactiveSelection(),
    compositionSpan(),
    gapCursor(),
    dropIndicator(),
    clickBelow(),
    baseKeymap(),
  );
}
