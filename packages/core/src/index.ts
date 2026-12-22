// The primitives, as CodeMirror's: extensions made of facet inputs, ordered by precedence, some in
// compartments that change while the editor runs.
export { Compartment } from "./config";
export {
  type CombinedConfig,
  type Extension,
  type ComputeContext,
  type Dependency,
  type ExtensionContext,
  Facet,
  facetValue,
  type Filled,
  Prec,
  union,
} from "./facet";
export { Effect } from "./transaction";
export { Command } from "./commands";
export { type MeasureRequest, requestMeasure, ViewPlugin } from "./view";

// The built-in facets: what the schema, the plugins, the keys and the views are made from.
export { type KeyBindings, keymap } from "./facet";
export {
  correction,
  dispatchFilter,
  markSpecs,
  type NodeAttrSpec,
  nodeAttr,
  nodeSpecs,
  nodeViews,
  plugin,
  type PluginSource,
} from "./config";
export { inputRule } from "./commands";
export { onEffect, type TransactionListener, type TransactionUpdate, transactionListener } from "./view";

// What a screen reader says of what it can't see.
export { announce } from "./view";

// A state, its content and its mode.
export { type Content, type CreateStateOptions, createState, parseContent, setContent } from "./config";
export { type EditorMode, mode, type ModeOptions, modeOf, setMode } from "./mode";

// Commands every editor has: named ones that extensions add handlers to, and commands over types.
export {
  clearFormatting,
  deleteBackward,
  deleteForward,
  enter,
  indent,
  insertNode,
  isActive,
  outdent,
  redo,
  setBlockType,
  toggleBlockType,
  toggleMark,
  toggleWrap,
  undo,
} from "./commands";

// Words: translations every part reads.
export { phrase, type Phrases, phrases } from "./config";

export { type AttrsOf, attrsReader } from "./schema";
export type { DiagnosticCode, EditorDiagnostic, EditorError } from "./diagnostic";
export type { DiagnosticCodes } from "./diagnostic-codes";

// What the other @editor-components packages share. Left out of the published types
// (`stripInternal`): not API, and it may change in any release. Each is `@internal` where it is
// declared; the statements say so too, or the types' bundler keeps a re-export of a stripped name.
/** @internal */
export {
  changedMapping,
  changedRanges,
  effectsIn,
  imeCompositionOf,
  isDirectEdit,
  mapPos,
  mapPosOrNull,
  positionFinderOf,
  skipHistory,
  skipsHistory,
} from "./transaction";
/** @internal */
export { type ArrowDirection, arrowIsForward, directionOf, isComposing, isComposingKey, isDOMElement, isDOMNode, watchCompositions } from "./dom";
/** @internal */
export { addAttrs, sameFor } from "./schema";
/** @internal */
export { blockMark, isInCode, leafText, pasteOneLine, randomId, textSlice, translate } from "./config";
/** @internal */
export { type EditorErrorOptions, editorError, logWarning } from "./diagnostic";
/** @internal */
export { ariaKeyShortcuts, insertParagraph, type InsertParagraphOptions } from "./commands";
