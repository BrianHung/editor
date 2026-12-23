import type { EditorState, Transaction } from "prosemirror-state";
import { Facet } from "./facet";
import { effectValues, StateEffect } from "./transaction";

// Whose a transaction is: another peer's edit, or this editor's undo or redo, as the bindings and
// histories say. Features read the answers; a binding gives the tests.

/** The effect that marks a transaction as another peer's edit. */
export const remoteEffect = StateEffect.define<true>({ name: "remoteEffect" });

/** Tests that tell a collaboration binding's own transactions apart, by the binding's plugin key. */
export const remoteTransaction = Facet.define<(tr: Transaction) => boolean>({ name: "remoteTransaction" });

/** Whether `tr` brings in another peer's edit. `state` is any state of the editor. */
export function isRemoteTransaction(tr: Transaction, state: EditorState): boolean {
  if (effectValues(tr, remoteEffect).length) return true;
  for (const recognise of remoteTransaction.get(state)) if (recognise(tr)) return true;
  return false;
}

/** A position to find again after another peer's change: `assoc` -1 to stay after what is before it, 1 before what is after it. */
export interface KeptPosition {
  pos: number;
  assoc: -1 | 1;
}

/**
 * The positions a plugin needs found exactly after another peer's change: a comment's ends, say,
 * which follow the plugin's state (`keptPosition.from(key, …)`). A binding that can follow them
 * (`positionFinder`) keeps them before the change comes.
 */
export const keptPosition = Facet.define<readonly KeptPosition[]>({ name: "keptPosition" });

/**
 * A binding's way to find positions again after another peer's change, where diffing a
 * change written as one step over the whole document can only guess: beside a
 * repeated character it can't tell which one was typed. Given the change, it answers where a kept
 * position went, or null for one it doesn't know.
 */
export const positionFinder = Facet.define<(tr: Transaction, state: EditorState) => ((pos: number, assoc: -1 | 1) => number | null) | null>({
  name: "positionFinder",
});

/** @internal How a binding finds positions again after `tr`, another peer's change, or null when none follows it (`positionFinder`). */
export function positionFinderOf(tr: Transaction, state: EditorState): ((pos: number, assoc: -1 | 1) => number | null) | null {
  for (const find of positionFinder.get(state)) {
    const found = find(tr, state);
    if (found) return found;
  }
  return null;
}

/**
 * Tests for edits that are an undo event of their own: neither joins the edit before it, nor does
 * the edit after it join them, however close in time and place. A picked completion is one
 * (`autocompletion` adds the test), so undoing the words typed after a mention leaves the mention.
 * `state` is the state `tr` applies to. `history.isolate` marks one by hand.
 */
export const ownUndoEvent = Facet.define<(tr: Transaction, state: EditorState) => boolean>({ name: "ownUndoEvent" });

/** Whether `tr` is an undo event of its own, by any test in `ownUndoEvent`. */
export const isOwnUndoEvent = (tr: Transaction, state: EditorState): boolean => ownUndoEvent.get(state).some((test) => test(tr, state));

/**
 * Tests that tell undo and redo apart from other edits: the history's (`history` adds
 * it) and a collaboration binding's own undo manager's (`yjsSync`, `loroSync`).
 */
export const historyTransaction = Facet.define<(tr: Transaction) => boolean>({ name: "historyTransaction" });

/**
 * Whether `tr` undoes or redoes an edit made in this editor, by any history it has
 * (`historyTransaction`). Such a transaction is this editor's own, never another peer's, even
 * when a binding applies it as it applies a peer's change. `state` is any state of the editor.
 */
export function isHistoryTransaction(tr: Transaction, state: EditorState): boolean {
  for (const recognise of historyTransaction.get(state)) if (recognise(tr)) return true;
  return false;
}
