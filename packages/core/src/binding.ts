/*
 * `@editor-components/core/binding`: for code that binds a view to a state, a plain `EditorView`
 * (`dispatchTransaction`) or one whose state is kept outside it (`Editor.Root`'s, in React, or your
 * own), for a collaboration binding's replica, and for a UI framework that draws nodes and marks
 * (`nodeComponents`, `markComponents`, `ComponentTypes`) or reads the view's direction.
 */

export { addTransactionListener, dispatchTransaction, filterDispatch, recordTransactions } from "./view";
export { resolveExtension, settle } from "./config";
export { carryOver, copyMeta, isRemoteTransaction, rebaseTransaction } from "./transaction";
export { readMutations } from "./dom";
export { nodeMarksAsAttrs, withNodeMarks } from "./node-marks";
export { type ComponentTypes, type Components, type MarkComponent, markComponents, type NodeComponent, nodeComponents } from "./config";
export { type Direction, textDirection } from "./direction";
