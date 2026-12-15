import type { Command, EditorState, Transaction } from "prosemirror-state";
import { Mapping, StepMap } from "prosemirror-transform";
import { changedMapping } from "./changes";
import { effectsIn, mapEffects, setEffects } from "./effect";
import { applyPastMode } from "./mode";

// Transactions made from others: several commands' as one, and one moved onto a newer state.

/** The meta keys ProseMirror's own modules set, which a transaction made in place of another keeps. */
const CARRIED_META = ["addToHistory", "composition", "pointer", "paste", "uiEvent"];

function carryMeta(from: Transaction, to: Transaction) {
  for (const key of CARRIED_META) {
    const value = from.getMeta(key);
    if (value !== undefined) to.setMeta(key, value);
  }
}

/**
 * Add `next`, made from `tr`'s document, to `tr`: its steps, selection, stored marks, scroll, meta
 * and effects.
 */
function extendWith(tr: Transaction, next: Transaction, state: EditorState): Transaction {
  for (const step of next.steps) tr.step(step);
  if (next.selectionSet) tr.setSelection(next.selection.map(tr.doc, StepMap.empty));
  if (next.storedMarksSet) tr.setStoredMarks(next.storedMarks);
  if (next.scrolledIntoView) tr.scrollIntoView();
  carryMeta(next, tr);
  for (const plugin of state.plugins) {
    const value = next.getMeta(plugin);
    if (value !== undefined) tr.setMeta(plugin, value);
  }
  return setEffects(tr, [...mapEffects(effectsIn(tr), next.mapping), ...effectsIn(next)]);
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
  carryMeta(tr, next);
  return setEffects(next, mapEffects(effectsIn(tr), mapping));
}

/**
 * A command that runs `commands` in turn, each on the state the ones before it left, and dispatches
 * one transaction. It applies only when every command does.
 *
 * Asked without `dispatch`, it asks each command of `state` itself, not of the state the ones before
 * it would leave, since that state exists only once they run. So it answers whether every command
 * applies now: where one applies only after another, or no longer does, the answer and the run
 * differ. A step that may have nothing left to do is a command that returns true either way.
 */
export function sequence(...commands: Command[]): Command {
  return (state, dispatch, view) => {
    if (!dispatch) return commands.every((command) => command(state, undefined, view));
    const tr = state.tr;
    let current = state;
    for (const command of commands) {
      const made: Transaction[] = [];
      if (!command(current, (t) => made.push(t), view)) return false;
      for (const t of made) {
        // What plugins append to it (a normalizer) is in the state the next command is given, so in the transaction too.
        const applied = applyPastMode(current, t);
        for (const each of applied.transactions) extendWith(tr, each, state);
        current = applied.state;
      }
    }
    dispatch(tr);
    return true;
  };
}
