import { plugins, type Extension } from "@editor-components/core";
import { gapCursor as pmGapCursor } from "prosemirror-gapcursor";

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * ProseMirror's gap cursor: a cursor between two blocks where no text can go, such as before a
 * code block, table or image at the start of the document, after one at the end, or between two of
 * them. The arrows and a click reach it, and typing there starts a paragraph. It is drawn as
 * `.ProseMirror-gapcursor`, which `@editor-components/react`'s content styles draw with the
 * `--editor-gap-cursor-*` tokens.
 */
export const gapCursor = (): Extension => (made ??= plugins.of(pmGapCursor()));
