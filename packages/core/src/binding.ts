/*
 * `@editor-components/core/binding`: for a view whose state is kept outside it (`Editor.Root`'s, in
 * React, or your own), which a plain `EditorView` with core's `dispatchTransaction` doesn't need,
 * and for a collaboration binding's replica.
 */

export { recordTransactions } from "./view";
export { carryOver, copyMeta, rebaseTransaction } from "./transaction";
export { readMutations } from "./dom";
export { nodeMarksAsAttrs, withNodeMarks } from "./node-marks";
