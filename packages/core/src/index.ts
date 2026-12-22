// The primitives, as CodeMirror's: extensions made of facet inputs, ordered by precedence, some in
// compartments that change while the editor runs.
export { Compartment } from "./config";
export {
  type CombinedConfig,
  type Extension,
  type ComputeContext,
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
  plugins,
  type PluginSource,
  type ResolvedExtension,
  type ResolveExtensionOptions,
} from "./config";
export { inputRule } from "./input-rules";
export { onEffect, type TransactionListener, type TransactionUpdate, transactionListener } from "./view";

// A state, its content and its mode.
export { type Content, type CreateStateOptions, createState, htmlOf, type HTMLOptions, parseContent, setContent, textOf } from "./content";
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
export { phrase, type Phrases, phrases } from "./phrases";

export { type AttrsOf, attrsReader } from "./attrs";
export type { DiagnosticCode, EditorDiagnostic, EditorError } from "./diagnostic";
export type { DiagnosticCodes } from "./diagnostic-codes";
