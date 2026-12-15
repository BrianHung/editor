import { definePlugin } from "@editor-components/core";
import { imeSpan } from "prosemirror-safari-ime-span";

/**
 * An empty span kept after the cursor while an input method composes, from
 * prosemirror-safari-ime-span. Safari otherwise deletes the block around the text when the
 * composition ends, if the block was left empty and has `position: relative` (a toggle list's
 * first line, a toggle heading, a table cell). Nothing in other browsers.
 */
export const defineCompositionSpan = () => definePlugin(imeSpan);
