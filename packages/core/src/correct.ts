import { type EditorState, Plugin, type Transaction } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";
import { correction } from "./extension";
import { allowDocChange, allowsAsIs } from "./mode";
import { isHistoryTransaction, isRemoteTransaction } from "./origin";
import { correctedKey, rewritten } from "./rewrite";
import { copyMeta, effectsIn, StateEffect } from "./transaction";

// The rewrites and corrections of the editor's own transactions, run in `state.apply` as in a view's
// dispatch: the view applies the corrected transaction in place of the one dispatched, and
// `state.apply`, which can't, applies the one given and appends what makes it the same.

/** Whether `tr` is an edit of the editor's own: never another peer's, nor an undo or redo. */
const isOwn = (tr: Transaction, state: EditorState) => !isRemoteTransaction(tr, state) && !isHistoryTransaction(tr, state);

/** Run `state`'s corrections on `tr`, when it is an edit of the editor's own. */
function correct(tr: Transaction, state: EditorState): void {
  if (isOwn(tr, state)) for (const each of correction.get(state)) each(tr, state);
}

/**
 * What a view applies in place of `tr`, dispatched to `state`: its rewrite (an edit recorded as
 * suggestions) with the corrections run on it, marked so `state.apply` runs neither again. The view's
 * dispatch and `Editor.Root` call it; a view whose state you keep may too, or apply `tr` as it is,
 * which ends in the same state.
 */
export function correctTransaction(state: EditorState, tr: Transaction): Transaction {
  const out = rewritten(tr, state);
  if (out.getMeta(correctedKey)) return out;
  correct(out, state);
  return out.setMeta(correctedKey, true);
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
 * What turns `tr`, applied to `before` and leaving `after`, into its rewrite with the corrections
 * run: the steps of `tr`'s that its rewrite doesn't start with taken back, last first, then the
 * rewrite's and the corrections' after those it shares, with the rewrite's selection, effects and
 * meta. In `tr`'s undo event. Null where that is nothing.
 */
function correctionOf(tr: Transaction, before: EditorState, after: EditorState): Transaction | null {
  const out = rewritten(tr, before);
  if (out === tr && !(isOwn(tr, before) && correction.get(before).length)) return null;
  // The steps a rewrite kept (an edit let through as typed) stay applied, so a plugin that follows steps sees each once.
  let kept = 0;
  while (kept < tr.steps.length && out.steps[kept] === tr.steps[kept]) kept++;
  const again = copyTransaction(out, before);
  correct(again, before);
  const fix = after.tr;
  for (let i = tr.steps.length - 1; i >= kept; i--) {
    const [step, doc] = [tr.steps[i], tr.docs[i]];
    if (step && doc) fix.step(step.invert(doc));
  }
  for (const step of again.steps.slice(kept)) fix.step(step);
  if (out !== tr) {
    const selection = again.selection.map(fix.doc, new Mapping());
    if (!selection.eq(fix.selection)) fix.setSelection(selection);
    if (again.storedMarksSet) fix.setStoredMarks(again.storedMarks);
    if (again.scrolledIntoView) fix.scrollIntoView();
    const own = effectsIn(tr);
    StateEffect.add(fix, ...effectsIn(again).filter((effect) => !own.includes(effect)));
    // An edit's own record goes in its event, whatever the record says of the history.
    copyMeta(again, fix, tr.docChanged ? ["addToHistory"] : []);
  }
  if (!fix.docChanged && !fix.selectionSet && !fix.storedMarksSet) return null;
  // In the mode's guard as the edit it corrects, which the guard let through.
  return allowDocChange(fix.setMeta(correctedKey, true));
}

/**
 * `trs`, the steps of those in `back` taken back, last first, each mapped past what came after it,
 * as an undo takes an event back. Null when nothing is left to take back.
 */
function takenBack(trs: readonly Transaction[], back: readonly Transaction[], state: EditorState): Transaction | null {
  const steps = trs.flatMap((tr) => tr.steps.map((step, i) => ({ step, doc: tr.docs[i] ?? tr.doc, back: back.includes(tr) })));
  const mapping = new Mapping(steps.map(({ step }) => step.getMap()));
  const out = state.tr;
  for (const [i, { step, doc, back }] of [...steps.entries()].reverse()) {
    const inverse = back ? step.invert(doc).map(mapping.slice(i + 1)) : null;
    if (inverse && !out.maybeStep(inverse).failed) mapping.appendMap(inverse.getMap(), i);
  }
  return out.docChanged ? allowDocChange(out.setMeta(correctedKey, true)) : null;
}

/**
 * The rewrites and corrections of a transaction applied without a view's dispatch (`state.apply` in
 * a test, a server's transform): so no state breaks an invariant, or keeps an edit the mode records
 * otherwise, however it was made. It comes right after the configuration's own plugin, so it is the
 * first to see a transaction, before any other plugin appends one. Only an edit is rewritten, never
 * what a plugin appends to one; the mode's guard, which can't tell them apart, lets either through
 * as its rewrite would be, so an appended change the mode doesn't let in as it is is taken back.
 */
export const corrections = new Plugin({
  appendTransaction(trs, before, after) {
    const [tr] = trs;
    if (trs.length === 1 && tr && !tr.getMeta("appendedTransaction")) return tr.getMeta(correctedKey) ? null : correctionOf(tr, before, after);
    const refused = trs.filter((t) => t.docChanged && !t.getMeta(correctedKey) && !allowsAsIs(after, t));
    return refused.length ? takenBack(trs, refused, after) : null;
  },
});
