/*
 * `@editor-components/core/binding`: for code that binds a view to a state, a plain `EditorView`
 * (`dispatchTransaction`) or one whose state is kept outside it (`Editor.Root`'s, in React, or your
 * own), and for a collaboration binding's replica.
 */

export { addTransactionListener, dispatchTransaction, filterDispatch, recordTransactions } from "./view";
export { resolveExtension, settle } from "./config";
export { carryOver, copyMeta, isRemoteTransaction, rebaseTransaction } from "./transaction";
export { readMutations } from "./dom";
export { nodeMarksAsAttrs, withNodeMarks } from "./node-marks";
