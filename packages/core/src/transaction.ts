import type { Command, EditorState, Selection, Transaction } from "prosemirror-state";
import { Mapping, StepMap } from "prosemirror-transform";
import { changedMapping } from "./changes";
import { effectsIn, setEffects, StateEffect } from "./effect";
import { allowDocChange, isAllowedDocChange } from "./mode";
import { skipHistory, skipsHistory } from "./history";

// Transactions made from others: several commands' as one, and one moved onto a newer state.

/** A transaction's meta, which ProseMirror keeps private but a command may set under any key (`closeHistory`'s). */
const metaOf = (tr: Transaction) => (tr as unknown as { meta: Readonly<Record<string, unknown>> }).meta;

/**
 * Copy `from`'s meta to `to`, for a transaction made in place of another (a rebase, a suggestion's
 * record): every key a command set, under any name, but those in `skip`. An appended transaction's
 * mark is its own, so it is never copied. Returns `to`.
 */
export function copyMeta(from: Transaction, to: Transaction, skip: readonly string[] = []): Transaction {
  for (const [key, value] of Object.entries(metaOf(from))) if (key !== "appendedTransaction" && !skip.includes(key)) to.setMeta(key, value);
  return to;
}

/**
 * Give `to`, made in place of `from`, what `from` sets besides its steps: `selection` (`from`'s, as
 * it falls in `to`'s document), its stored marks and its scroll. Returns `to`.
 */
export function carryOver(from: Transaction, to: Transaction, selection: Selection): Transaction {
  to.setSelection(selection);
  if (from.storedMarksSet) to.setStoredMarks(from.storedMarks);
  return from.scrolledIntoView ? to.scrollIntoView() : to;
}

/**
 * Add `next`, made from `tr`'s document, to `tr`: its steps, selection, stored marks, scroll and
 * effects, and its meta when it is a command's own, but `addToHistory`, which is the whole
 * sequence's (`sequence`).
 */
function extendWith(tr: Transaction, next: Transaction, effects: readonly StateEffect<unknown>[], own: boolean): Transaction {
  const carried = [...StateEffect.mapEffects(effectsIn(tr), next.mapping), ...effects];
  for (const step of next.steps) tr.step(step);
  if (next.selectionSet) tr.setSelection(next.selection.map(tr.doc, StepMap.empty));
  if (next.storedMarksSet) tr.setStoredMarks(next.storedMarks);
  if (next.scrolledIntoView) tr.scrollIntoView();
  // An appended transaction's meta is about it alone: a normalizer's `addToHistory: false` isn't the command's.
  if (own) copyMeta(next, tr, ["addToHistory"]);
  return setEffects(tr, carried);
}

/**
 * `tr`, made from an older document, as a transaction on `state`, `applied` being the transactions
 * between. Null when `applied` doesn't reach `tr`'s document or `tr` carries a plugin's meta.
 */
export function rebaseTransaction(tr: Transaction, applied: readonly Transaction[], state: EditorState): Transaction | null {
  const start = applied.findIndex((t) => t.before === tr.before);
  if (start < 0 || state.plugins.some((plugin) => tr.getMeta(plugin) !== undefined)) return null;
  const { steps } = tr;
  // From `tr`'s document back to the one it was made from, then on to `state`'s.
  const mapping = new Mapping();
  for (const step of [...steps].reverse()) mapping.appendMap(step.getMap().invert());
  for (const t of applied.slice(start)) mapping.appendMapping(changedMapping(t));
  const next = state.tr;
  steps.forEach((step, i) => {
    // The step's own inverse is at `inverse`; what follows it is the way to `next.doc`.
    const inverse = steps.length - 1 - i;
    const mapped = step.map(mapping.slice(inverse + 1));
    // A step that applies mirrors its inverse, so the steps after it map through the pair as through nothing.
    if (mapped && !next.maybeStep(mapped).failed) mapping.appendMap(mapped.getMap(), inverse);
  });
  if (tr.selectionSet) next.setSelection(tr.selection.map(next.doc, mapping));
  if (tr.storedMarksSet) next.setStoredMarks(tr.storedMarks);
  if (tr.scrolledIntoView) next.scrollIntoView();
  next.setTime(tr.time);
  copyMeta(tr, next);
  return setEffects(next, StateEffect.mapEffects(effectsIn(tr), mapping));
}

/**
 * A command that runs `commands` in turn, each on the state the ones before it left, and dispatches
 * one transaction. It applies only when every command does.
 *
 * Asked without `dispatch`, it asks each command of `state` itself, not of the state the ones before
 * it would leave, since that state exists only once they run. So it answers whether every command
 * applies now: where one applies only after another, or no longer does, the answer and the run
 * differ. A step that may have nothing left to do is a command that returns true either way.
 *
 * The transaction stays out of the history only when the commands' own do: those that edit, or
 * every one when none edits. A selection step's `addToHistory: false` isn't the edit's after it.
 */
export function sequence(...commands: Command[]): Command {
  return (state, dispatch, view) => {
    if (!dispatch) return commands.every((command) => command(state, undefined, view));
    const tr = state.tr;
    const own: Transaction[] = [];
    let current = state;
    for (const command of commands) {
      const made: Transaction[] = [];
      if (!command(current, (t) => made.push(t), view)) return false;
      for (const t of made) {
        // What plugins append to it (a normalizer) is in the state the next command is given, so in the transaction too.
        // Applied past the mode's guard, which judges the transaction dispatched whole (the suggest mode rewrites it).
        const effects = effectsIn(t);
        const applied = current.applyTransaction(isAllowedDocChange(t) ? t : allowDocChange(t));
        // A filter refused it (a limit, a lock): the whole sequence doesn't apply.
        if (!applied.transactions.length) return false;
        for (const each of applied.transactions) extendWith(tr, each, each === t ? effects : effectsIn(each), each === t);
        own.push(t);
        current = applied.state;
      }
    }
    const edits = own.filter((t) => t.docChanged);
    if ((edits.length ? edits : own).every(skipsHistory)) skipHistory(tr);
    dispatch(tr);
    return true;
  };
}
