import { Facet, mode, plugin, redo, StateEffect, undo, union, type Extension, imeCompositionOf, skipHistory, skipsHistory } from "@editor-components/core";
import { historyTransaction, isOwnUndoEvent, isRemoteTransaction, isHistoryTransaction as isUndoOrRedo, ownUndoEvent } from "@editor-components/core/binding";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from "prosemirror-transform";
import { closeHistory, history as pmHistory, isHistoryTransaction, redo as pmRedo, redoDepth, undo as pmUndo, undoDepth } from "prosemirror-history";

/** Options for `history`. */
export interface HistoryOptions {
  /** How many undo events are kept. Defaults to 200. */
  depth?: number | undefined;
  /** How far apart (ms) edits can be and still undo together. Defaults to 500. */
  newGroupDelay?: number | undefined;
  /**
   * Whether `tr` starts an undo event, given the state it applies to and the edit recorded before it
   * (null for the first). Asked only of the person's own edits: not of another peer's, an undo, one
   * kept out of the history, an IME's text or one appended to another. `history.split` has two.
   * Without it, edits close together in place and time undo together.
   */
  split?: ((tr: Transaction, state: EditorState, previous: Transaction | null) => boolean) | undefined;
}

/** `HistoryOptions` with each option set. */
interface Config {
  depth: number;
  newGroupDelay: number;
  split: NonNullable<HistoryOptions["split"]> | null;
}

/** What `history.isolate` marks, so a transaction made again from it (a rebase) still starts an event. */
const isolated = StateEffect.define<true>({ name: "historyIsolate" });

const lastEdit = new PluginKey<Transaction | null>("lastEdit");

/** Whether the last edit the history recorded was an undo event of its own, which the next one doesn't join. */
const closedAfter = new PluginKey<boolean>("historyClosedAfter");

/** Whether `split` is asked about `tr`: an edit of the person's own that prosemirror-history records. */
const asked = (tr: Transaction, state: EditorState) =>
  tr.docChanged &&
  !tr.getMeta("appendedTransaction") &&
  !skipsHistory(tr) &&
  !isHistoryTransaction(tr) &&
  imeCompositionOf(tr) === null &&
  !isRemoteTransaction(tr, state);

/**
 * Whether `tr` is another's to take back, never this history's: another peer's change, or another
 * history's undo or redo (a collaboration binding's undo manager), or appended to one.
 */
function othersOf(tr: Transaction, state: EditorState): boolean {
  const root: Transaction | undefined = tr.getMeta("appendedTransaction");
  const others = (t: Transaction) => isRemoteTransaction(t, state) || (isUndoOrRedo(t, state) && !isHistoryTransaction(t));
  return others(tr) || (!!root && others(root));
}

/** The steps of `tr`, applied to `state` again, kept out of the history: what the history maps its events over. */
function unrecorded(tr: Transaction, state: EditorState): Transaction {
  const copy = state.tr;
  for (const step of tr.steps) copy.step(step);
  return skipHistory(copy);
}

/**
 * prosemirror-history's plugin, closing its event before each transaction `split` says starts one:
 * as `closeHistory` does, in `state.apply` as in a view, without changing the transaction. Another
 * peer's change, and another history's undo, it maps its events over without recording.
 */
function historyPlugins({ depth, newGroupDelay, split }: Config): Plugin[] {
  const base = pmHistory({ depth, newGroupDelay });
  const field = base.spec.state;
  if (!field) return [base];
  const starts = (tr: Transaction, state: EditorState) =>
    isOwnUndoEvent(tr, state) || (asked(tr, state) && (!!closedAfter.getState(state) || (!!split && split(tr, state, lastEdit.getState(state) ?? null))));
  const recorded = new Plugin({
    ...base.spec,
    state: {
      init: field.init,
      apply: (tr, value, old, next) => {
        // Another's edit moves the events over it, and is none of them.
        if (tr.docChanged && !skipsHistory(tr) && othersOf(tr, old)) return field.apply(unrecorded(tr, old), value, old, next);
        return field.apply(tr, starts(tr, old) ? field.apply(closeHistory(old.tr), value, old, old) : value, old, next);
      },
    },
  });
  const closing = new Plugin<boolean>({
    key: closedAfter,
    state: { init: () => false, apply: (tr, closed, state) => (asked(tr, state) ? isOwnUndoEvent(tr, state) : closed) },
  });
  if (!split) return [recorded, closing];
  return [
    recorded,
    closing,
    new Plugin<Transaction | null>({ key: lastEdit, state: { init: () => null, apply: (tr, last, state) => (asked(tr, state) ? tr : last) } }),
  ];
}

const historyFacet = Facet.define<HistoryOptions, Config>({
  name: "history",
  combine: (inputs) => Facet.combineConfig(inputs, { depth: 200, newGroupDelay: 500, split: null }),
  enables: (self) =>
    union(
      plugin.compute([self], ({ facet }) => historyPlugins(facet(self))),
      historyTransaction.of(isHistoryTransaction),
      ownUndoEvent.of((tr) => StateEffect.valuesOf(tr, isolated).length > 0),
      undo.handler.of((state, dispatch, view) => mode.isEditable(state) && pmUndo(state, dispatch, view)),
      redo.handler.of((state, dispatch, view) => mode.isEditable(state) && pmRedo(state, dispatch, view)),
    ),
});

/**
 * Undo and redo: prosemirror-history's, run by core's `undo` (⌘Z) and `redo` (⌘⇧Z, ⌘Y) in a mode
 * that edits, and known as such (`isHistoryTransaction`). Added twice, the options must agree.
 */
export function history(options: HistoryOptions = {}): Extension {
  return historyFacet.of(options);
}

/**
 * Make `tr` an undo event of its own (`ownUndoEvent`): it joins neither the edit before it nor the
 * one after it. Returns `tr`.
 */
history.isolate = (tr: Transaction): Transaction => closeHistory(StateEffect.add(tr, isolated.of(true)));

/** Keep `tr` out of the undo history, as every history reads it (`addToHistory: false`). Returns `tr`. */
history.skip = skipHistory;

/** How many undo events `state` has: prosemirror-history's `undoDepth`. */
history.undoDepth = undoDepth;

/** How many redo events `state` has: prosemirror-history's `redoDepth`. */
history.redoDepth = redoDepth;

/** Whether every step of `tr` types or deletes text inside one line, changing no block and no mark. */
function isTyping(tr: Transaction): boolean {
  return tr.steps.every((step, i) => {
    const doc = tr.docs[i];
    if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd || !doc) return false;
    const $from = doc.resolve(step.from);
    // A closed slice that fits a line holds inline nodes only, so its first tells.
    return (step.slice.content.firstChild?.isInline ?? true) && $from.parent.inlineContent && $from.sameParent(doc.resolve(step.to));
  });
}

/** `split`s for `history`. */
history.split = {
  /** Every edit but typing after typing starts an event: a page undoes each Backspace that lifts a list item. */
  typing: (tr: Transaction, _state: EditorState, previous: Transaction | null): boolean => !(previous && isTyping(previous) && isTyping(tr)),
  /** A space typed after a word starts an event, so each word undoes on its own. Marks the keystroke sets (an autolink) may come with it. */
  word: (tr: Transaction, state: EditorState): boolean => {
    const [step, ...rest] = tr.steps;
    if (rest.some((s) => !(s instanceof AddMarkStep || s instanceof RemoveMarkStep))) return false;
    if (!(step instanceof ReplaceStep) || step.from !== step.to || step.slice.content.childCount !== 1) return false;
    const typed = step.slice.content.firstChild;
    return !!typed?.isText && /^\s/.test(typed.text ?? "") && /\S$/.test(state.doc.textBetween(Math.max(0, step.from - 1), step.from));
  },
};
