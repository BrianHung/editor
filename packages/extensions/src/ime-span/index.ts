import { definePlugin } from "@editor-components/core";
import { imeSpan } from "prosemirror-safari-ime-span";

/**
 * prosemirror-safari-ime-span: while an input method composes in Safari, an empty span after the
 * cursor keeps Safari from deleting the block around the text when the composition ends, which it
 * does to a block left empty that has `position: relative` (a toggle list's first line, a toggle
 * heading, a table cell). Nothing in other browsers.
 */
export const defineImeSpan = () => definePlugin(imeSpan);
