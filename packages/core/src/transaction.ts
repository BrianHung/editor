import type { Command, EditorState, Transaction } from "prosemirror-state";
import { Mapping, StepMap } from "prosemirror-transform";
import { changedMapping } from "./changes";
import { effectsIn, mapEffects, setEffects } from "./effect";

/*
 * Transactions made from others: several commands' as one (`sequence`), and one made from a document
 * the editor has moved past, moved onto the current state (`rebaseTransaction`).
 */

/**
 * The meta ProseMirror's own modules set and read by name, which a transaction made in place of
 * another keeps: whether undo records it (`addToHistory`), the composition it is part of
 * (`composition`), and what made it (`pointer`, `paste`, `uiEvent`). Every other key is a plugin's
 * own, made for the state the transaction was made from.
 */
const CARRIED_META = ["addToHistory", "composition", "pointer", "paste", "uiEvent"];

function carryMeta(from: Transaction, to: Transaction) {
  for (const key of CARRIED_META) {
    const value = from.getMeta(key);
    if (value !== undefined) to.setMeta(key, value);
  }
}

/**
 * Add what `next` does to `tr`, whose document `next` was made from (an equal one): its steps, the
 * selection and stored marks it set, its scroll, and its effects after `tr`'s, which move through its
 * steps. So several commands, each run on the state the one before it left, go out as one
 * transaction. Of its meta it carries ProseMirror's own, and that of the plugins of `state` (any
 * state of the editor), whose keys are known. Internal: `sequence` and `turnInto`.
 */
export function extendWith(tr: Transaction, next: Transaction, state: EditorState): Transaction {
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
 * `tr`, made from a document the editor has moved past, as a transaction on `state`: what a view whose
 * state is kept elsewhere (`Editor.Root`'s, in React) does with a transaction dispatched from the
 * state it last drew. `applied` holds the transactions applied since that document, oldest first,
 * ending at `state`.
 *
 * Its steps are mapped over `applied` as prosemirror-collab's `rebaseSteps` maps a peer's unconfirmed
 * steps over the ones confirmed before them, and a step whose place is gone (its text deleted
 * meanwhile) is left out. The selection and effects it carries move with them (`defineEffect`'s
 * `map`), and its stored marks, scroll, time and ProseMirror's own meta go with it.
 *
 * Null when it can't be: when `applied` doesn't reach back to its document, or when it carries a
 * plugin's own meta. That meta is the plugin's state for the older document (prosemirror-history's
 * undo carries the whole history it leaves), and a rebased copy would put it back over what was
 * applied since.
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
 * Commands as one: each runs on the state the ones before it left, what they dispatch goes out as
 * one transaction, so undo takes them back together, and if one doesn't apply, none do.
 * `sequence(toggleBold, setLink(url))(view.state, view.dispatch)`.
 *
 * Each command is given a real state, made with `state.apply` from what the ones before it
 * dispatched, and dispatches as it would alone. Asked without `dispatch` (can it run?), each
 * command is asked, without one, of the state as it is, as prosemirror-commands' `chainCommands`
 * passes `dispatch` through: whether each applies now, nothing run. A command that applies only
 * after the one before it has run says no then; write that pair against one transaction instead.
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
        const applied = current.applyTransaction(t);
        for (const each of applied.transactions) extendWith(tr, each, state);
        current = applied.state;
      }
    }
    dispatch(tr);
    return true;
  };
}
