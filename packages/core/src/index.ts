// The primitives, as CodeMirror's: extensions made of facet inputs, ordered by precedence, some in
// compartments that change while the editor runs.
export { Compartment } from "./extension";
export { type Extension, type ExtensionContext, Facet, Prec } from "./facet";
export { StateEffect } from "./transaction";

// A state and its content.
export type { Content } from "./extension";
export { type CreateStateOptions, createState, parseContent, type Reader, setContent } from "./state";
export type { Popup } from "./popup";

// Words: translations every part reads.
export { phrase, type Phrases, phrases } from "./phrases";

// The built-in facets: what the schema, the plugins, the keys and the views are made from. Input
// rules and listeners are with commands and views, below.
export { type KeyBindings, keymap } from "./facet";
export {
  correction,
  markSpecs,
  type NodeAttrSpec,
  nodeAttr,
  nodeSpecs,
  nodeViews,
  plugin,
} from "./extension";
// What the view draws the editable element, each node and mark with: classes, styles and other
// attributes, and where each block sits (`nodeContext`), never the document's.
export {
  attributesOf,
  decorationAttributes,
  decorationAttributesOf,
  markAttributes,
  markAttributesOf,
  nodeAttributes,
  nodeContext,
  nodeParts,
  setAttributes,
} from "./attributes";
export { type AttributesFor, contentAttributes, resolveAttributes, type ViewAttributes } from "./view-attributes";
export { type FileDropContext, type FileHandler, type FilePasteContext, fileDropHandler, filePasteHandler } from "./files";

// Commands: named ones every editor has, which extensions add handlers to, commands over types, and
// the input rules that run them as you type.
export { Command, inputRule } from "./commands";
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

// What menus offer, as data: prosemirror-menu's items, drawn by the app.
export {
  blockTypeItem,
  commandItem,
  markItem,
  type MenuItem,
  menuItemKeys,
  type MenuItemOptions,
  type MenuItemState,
  menuItemState,
  wrapItem,
} from "./menu";

// Why a change happened, and the listeners that hear it before it is kept and can leave it out.
export {
  type ChangeDetails,
  type ChangeListener,
  type ChangeListenerOptions,
  type ChangeReason,
  type ChangeSource,
  changeListener,
  isChangeCanceled,
  markSource,
  type ProposedChange,
  sourceOf,
} from "./details";

// Views: plugins that live as long as a view, its measuring, and what listens to its transactions.
export { type MeasureRequest, requestMeasure, ViewPlugin } from "./view";
export { PointerHover, type PointerHoverSpec, type PointerPoint } from "./hover";
export { effectListener, type TransactionListener, type TransactionUpdate, transactionListener } from "./view";

// What a screen reader says of what it can't see.
export { announce, announcement } from "./view";

// What a person may do: edit, suggest, comment or view.
export { type EditorMode, mode, type ModeOptions, modeOf } from "./mode";

export { type AttrsOf, attrsReader } from "./schema";
export type { DiagnosticCode, EditorDiagnostic, EditorError } from "./diagnostic";
export type { DiagnosticCodes } from "./diagnostic-codes";

// What the other @editor-components packages share. Left out of the published types
// (`stripInternal`): not API, and it may change in any release. Each is `@internal` where it is
// declared; the statements say so too, or the types' bundler keeps a re-export of a stripped name.
/** @internal */
export { changedMapping, changedNodes, changedRanges, mapPos, mapPosOrNull } from "./change";
/** @internal */
export { effectsIn, imeCompositionOf, skipHistory, skipsHistory } from "./transaction";
/** @internal */
export { isDirectEdit } from "./mode";
/** @internal */
export { positionFinderOf } from "./origin";
/** @internal */
export {
  type ArrowDirection,
  arrowIsForward,
  directionOf,
  isComposing,
  isComposingKey,
  isDOMElement,
  isDOMNode,
  coordsAtPosOrNull,
  posAtDOMOrNull,
  type ScrollerOptions,
  scrollerOf,
  watchCompositions,
} from "./dom";
/** @internal */
export { addAttrs, sameFor } from "./schema";
/** @internal */
export { blockMark, rewrite } from "./extension";
/** @internal */
export { copyTransaction } from "./correct";
/** @internal */
export { changeDetails } from "./details";
/** @internal */
export { flushDOM, readMutations } from "./view-internals";
/** @internal */
export { formatFileSize, isInCode, leafText, pasteOneLine, randomId, textSlice } from "./text";
/** @internal */
export { translate } from "./phrases";
/** @internal */
export { type EditorErrorOptions, editorError, logWarning } from "./diagnostic";
/** @internal */
export { ariaKeyShortcuts, insertParagraph, type InsertParagraphOptions, selectedNodes } from "./commands";
