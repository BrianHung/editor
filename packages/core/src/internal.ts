// `@editor-components/core/internal`: what the other @editor-components packages share. Not public
// API: it may change in any release.

export { effectsIn } from "./transaction";
export { isAllowedDocChange } from "./transaction";
export { changedMapping, changedRanges, mapPos, mapPosOrNull } from "./changes";
export { historyTransactions, imeCompositionOf, isUndoRedo, setUndoGroup, skipHistory, skipsHistory, undoGroupOf } from "./transaction";
export { type KeptPosition, keptPositions, positionFinderOf, positionFinder, remoteEffect, remoteTransactions } from "./transaction";
export { isComposing, watchCompositions } from "./dom";
export { isDOMNode } from "./dom";
export { addAttrs } from "./schema";
export { leafText, pasteOneLine, textSlice } from "./content";
export { randomId } from "./content";
export { type EditorErrorOptions, editorError, logWarning } from "./diagnostic";
