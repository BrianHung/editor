import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";
import { correction, rewrite } from "./extension";
import { allowDocChange } from "./mode";
import { isHistoryTransaction, isRemoteTransaction } from "./origin";
import { copyMeta, effectsIn, StateEffect } from "./transaction";

// How the editor's own transactions are recorded and corrected, each in one place.
//
// A rewrite (the suggest mode's record of an edit) replaces the edit, which only the code applying
// it can do: ProseMirror's `state.apply` can't replace a transaction, and applying the edit to take
// it back after would carry every position a plugin keeps through it, so a comment on text a
// suggested delete strikes would lose its range. So the mode's guard refuses an edit its mode records
// otherwise, and each dispatch applies `correctTransaction(state, tr)`, a bare state's caller too.
//
// A correction only adds steps, so it is run in `state.apply` alone, which appends them in the
// edit's undo event, in a view as in a bare state.

/** Whether `tr` is an edit of the editor's own: never another peer's, nor an undo or redo. */
const isOwn = (tr: Transaction, state: EditorState) => !isRemoteTransaction(tr, state) && !isHistoryTransaction(tr, state);

/** Marks a transaction a rewrite made, which none rewrites again. */
const rewrittenKey = new PluginKey<true>("rewritten");

/**
 * What to apply in place of `tr`, dispatched to `state`: its rewrites in turn (the suggest mode's
 * record of an edit as suggestions), or `tr` itself where none applies. Every dispatch applies it,
 * as core's `dispatchTransaction` and `Editor.Root` do. The mode's guard refuses an edit its mode
 * records otherwise, so `tr` applied as it is changes nothing rather than something else.
 */
export function correctTransaction(state: EditorState, tr: Transaction): Transaction {
  if (tr.getMeta(rewrittenKey)) return tr;
  let out = tr;
  for (const each of rewrite.get(state)) out = each(out, state);
  return out === tr ? tr : out.setMeta(rewrittenKey, true);
}

/**
 * @internal `tr`'s steps, selection, stored marks, scroll, effects and the metas `copyMeta` copies,
 * on a transaction of `state`'s own: what a rewrite changes in place of `tr`, which it leaves as it is.
 */
export function copyTransaction(tr: Transaction, state: EditorState): Transaction {
  const copy = state.tr;
  for (const step of tr.steps) copy.step(step);
  // The same selection in the document built again: any selection class maps, where only registered ones read back from JSON.
  if (tr.selectionSet) copy.setSelection(tr.selection.map(copy.doc, new Mapping()));
  if (tr.storedMarksSet) copy.setStoredMarks(tr.storedMarks);
  if (tr.scrolledIntoView) copy.scrollIntoView();
  const effects = effectsIn(tr);
  if (effects.length) StateEffect.add(copy, ...effects);
  return copyMeta(tr, copy);
}

/**
 * The steps `state`'s corrections add to `tr`, applied to `before` and leaving `after`, on a
 * transaction of their own. Null where they add none.
 */
function correctionOf(tr: Transaction, before: EditorState, after: EditorState): Transaction | null {
  const fixes = correction.get(before);
  if (!fixes.length || !isOwn(tr, before)) return null;
  const again = copyTransaction(tr, before);
  for (const fix of fixes) fix(again, before);
  if (again.steps.length === tr.steps.length) return null;
  const out = after.tr;
  for (const step of again.steps.slice(tr.steps.length)) out.step(step);
  // In the mode's guard as the edit it corrects, which the guard let through.
  return allowDocChange(out);
}

/**
 * The corrections of each of the editor's own transactions, in `state.apply`, so no state breaks an
 * invariant however it was made. It comes right after the configuration's own plugin, so it is the
 * first to see a transaction, before any other plugin appends one. Only an edit is corrected, never
 * what a plugin appends to one.
 */
export const corrections = new Plugin({
  appendTransaction(trs, before, after) {
    const [tr] = trs;
    return trs.length === 1 && tr && !tr.getMeta("appendedTransaction") ? correctionOf(tr, before, after) : null;
  },
});
