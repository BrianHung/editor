/*
 * `@editor-components/core/binding`: for a view whose state is kept outside it (`Editor.Root`'s, in
 * React, or your own). A plain `EditorView` with core's `dispatchTransaction` needs neither.
 */

export { recordTransactions } from "./dispatch";
export { carryOver, copyMeta, rebaseTransaction } from "./transaction";
export { readMutations } from "./view-internals";
