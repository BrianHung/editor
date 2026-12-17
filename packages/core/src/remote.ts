import type { EditorState, Transaction } from "prosemirror-state";
import { effectValues, StateEffect } from "./effect";
import { Facet, facetValue } from "./facet";

// Another peer's edits, told apart from this editor's own.

/** The effect that marks a transaction as another peer's edit. */
export const remoteEffect = StateEffect.define<true>();

/** Tests that tell a collaboration binding's own transactions apart, by the binding's plugin key. */
export const remoteTransactions = Facet.define<(tr: Transaction) => boolean>({ name: "remoteTransactions" });

/** Whether `tr` brings in another peer's edit. `state` is any state of the editor. */
export function isRemoteTransaction(tr: Transaction, state: EditorState): boolean {
  if (effectValues(tr, remoteEffect).length) return true;
  for (const recognise of facetValue(state, remoteTransactions)) if (recognise(tr)) return true;
  return false;
}

/** A position to find again after another peer's change: `assoc` -1 to stay after what is before it, 1 before what is after it. */
export interface KeptPosition {
  pos: number;
  assoc: -1 | 1;
}

/**
 * The positions a plugin needs found exactly after another peer's change, in `state`: a comment's
 * ends, say. A binding that can follow them (`positionFinders`) keeps them before the change comes.
 */
export const keptPositions = Facet.define<(state: EditorState) => readonly KeptPosition[]>({ name: "keptPositions" });

/**
 * A binding's way to find positions again after another peer's change, where `changedMapping`,
 * which diffs a change written as one step over the whole document, can only guess: beside a
 * repeated character it can't tell which one was typed. Given the change, it answers where a kept
 * position went, or null for one it doesn't know.
 */
export const positionFinders = Facet.define<(tr: Transaction, state: EditorState) => ((pos: number, assoc: -1 | 1) => number | null) | null>({
  name: "positionFinders",
});

/** How a binding finds positions again after `tr`, another peer's change, or null when none follows it (`positionFinders`). */
export function positionFinderOf(tr: Transaction, state: EditorState): ((pos: number, assoc: -1 | 1) => number | null) | null {
  for (const find of facetValue(state, positionFinders)) {
    const found = find(tr, state);
    if (found) return found;
  }
  return null;
}
