// `@editor-components/core/internal`: what the other @editor-components packages share. Not public
// API: it may change in any release.

export { effectsIn } from "./transaction";
export { isDirectEdit } from "./transaction";
export { changedMapping, changedRanges, mapPos, mapPosOrNull } from "./changes";
export { historyTransactions, imeCompositionOf, isUndoRedo, skipHistory, skipsHistory } from "./transaction";
export { type KeptPosition, keptPositions, positionFinderOf, positionFinder, remoteEffect, remoteTransactions } from "./transaction";
export { isComposing, isComposingKey, isDOMElement, isDOMNode, watchCompositions } from "./dom";
export { addAttrs, sameFor } from "./schema";
export { isInCode, leafText, pasteOneLine, randomId, textSlice } from "./content";
export { type EditorErrorOptions, editorError, logWarning } from "./diagnostic";
export { ariaKeyShortcuts, insertParagraph, type InsertParagraphOptions } from "./commands";
export { blockMarks } from "./config";
export { keepsBlockMarks } from "./node-marks";
export { translate } from "./phrases";
export { type ArrowDirection, arrowIsForward, directionOf } from "./direction";
