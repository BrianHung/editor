// `@editor-components/core/internal`: what the other @editor-components packages share. Not public
// API: it may change in any release.

export { effectsIn } from "./transaction";
export { allowDocChange, bookkeeping, directEdit, isAllowedDocChange, isDirectEdit } from "./transaction";
export { changedMapping, changedRanges, mapPos, mapPosOrNull } from "./changes";
export { historyTransactions, imeCompositionOf, isUndoRedo, setUndoGroup, skipHistory, skipsHistory, undoGroupOf } from "./transaction";
export { type KeptPosition, keptPositions, positionFinderOf, positionFinder, remoteEffect, remoteTransactions } from "./transaction";
export { isComposing, isComposingKey, isDOMElement, isDOMNode, watchCompositions } from "./dom";
export { addAttrs } from "./schema";
export { isInCode, leafText, pasteOneLine, randomId, textSlice } from "./content";
export { type EditorErrorOptions, editorError, isEditorError, logWarning } from "./diagnostic";
export { ariaKeyShortcuts, insertParagraph, type InsertParagraphOptions } from "./commands";
export { blockMarks } from "./config";
export { keepsBlockMarks } from "./node-marks";
export { translate } from "./phrases";
export { type ArrowDirection, arrowIsForward, directionOf } from "./direction";
