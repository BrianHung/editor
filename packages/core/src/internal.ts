// `@editor-components/core/internal`: what the other @editor-components packages share. Not public
// API: it may change in any release.

export { blockMarks, dispatchFilters, keymap, markComponents, nodeAttrs, nodeComponents, nodeViews, plugins } from "./builtins";
export { inputRules } from "./input-rules";
export { effectsIn } from "./effect";
export { filterDispatch } from "./dispatch";
export { isAllowedDocChange } from "./mode";
export { changedMapping, changedRanges, mapPos, mapPosOrNull } from "./changes";
export { historyTransactions, imeCompositionOf, isUndoRedo, setUndoGroup, skipHistory, skipsHistory, undoGroupOf } from "./history";
export { type KeptPosition, keptPositions, positionFinderOf, positionFinders, remoteEffect, remoteTransactions } from "./remote";
export { isComposing, watchCompositions } from "./composing";
export { isDOMNode } from "./dom";
export { addAttrs } from "./schema";
export { leafText, pasteOneLine, textSlice } from "./text";
export { randomId } from "./id";
export { type EditorErrorOptions, editorError, logWarning } from "./diagnostic";
