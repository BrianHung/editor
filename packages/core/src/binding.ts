/*
 * `@editor-components/core/binding`: for code that binds a view to a state, a plain `EditorView`
 * (`dispatchTransaction`) or one whose state is kept outside it (`Editor.Root`'s, in React, or your
 * own): each applies what it is dispatched with `applyDispatch`. Also for a collaboration binding's
 * replica, and for a UI framework that draws nodes and marks (`nodeComponents`, `markComponents`,
 * `componentsOf`, `ComponentTypes`, `hasMarkComponents`, `attributedMarkSpec`, `attributedNodeSpec`, `nodePartsOf`) or reads the view's direction.
 *
 * A collaboration binding says which transactions are another peer's (`remoteEffect`, or a test given
 * to `remoteTransaction`) and which are its own undo manager's (`historyTransaction`); features read
 * them with `isRemoteTransaction` and `isHistoryTransaction`. A binding that draws the view's DOM
 * itself reads what the browser did to it with `readMutations` and `flushDOM`. A binding that can follow positions through a
 * peer's change gives `positionFinder` and keeps what `keptPosition` lists, and one whose replica
 * drops marks on blocks says so with `keepsBlockMarks`. An undo history reads `isOwnUndoEvent` for
 * the edits that are an undo event of their own, which features give with `ownUndoEvent`.
 */

export { addTransactionListener, recordTransactions } from "./view";
export { type AppliedDispatch, type ApplyDispatchOptions, applyDispatch, dispatchTransaction } from "./dispatch";
export { correctTransaction } from "./correct";
export { componentsOf, type ResolvedExtension, type ResolveExtensionOptions, resolveExtension, settle } from "./config";
export { carryOver, copyMeta, rebaseTransaction } from "./transaction";
export {
  historyTransaction,
  ownUndoEvent,
  isOwnUndoEvent,
  isHistoryTransaction,
  isRemoteTransaction,
  type KeptPosition,
  keptPosition,
  positionFinder,
  remoteEffect,
  remoteTransaction,
} from "./origin";
export { keepsBlockMarks, nodeMarksAsAttrs, withNodeMarks } from "./schema";
export type { Components } from "./config";
export { type ComponentTypes, type MarkComponent, markComponents, type NodeComponent, nodeComponents } from "./extension";
export { type Direction, textDirection } from "./dom";
export { attributedMarkSpec, attributedNodeSpec, hasMarkComponents, nodePartsOf } from "./attributes";
export { flushDOM, readMutations } from "./view-internals";
