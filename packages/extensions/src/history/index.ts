import {
  Command,
  dispatchFilter,
  Effect,
  mode,
  plugin,
  redo,
  undo,
  union,
  type Extension,
  imeCompositionOf,
  skipHistory,
  skipsHistory,
  sameFor,
} from "@editor-components/core";
import { isRemoteTransaction, historyTransaction } from "@editor-components/core/binding";

import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from "prosemirror-transform";
import { closeHistory, history as pmHistory, isHistoryTransaction, redo as historyRedo, redoDepth, undo as historyUndo, undoDepth } from "prosemirror-history";

/** An edit the history is about to record, for an `UndoGrouping` to place. */
export interface UndoEdit {
  /** The edit. */
  tr: Transaction;
  /** The state it applies to. */
  state: EditorState;
  /** The edit recorded before it, or null for the first. */
  previous: Transaction | null;
  /** `HistoryOptions.newGroupDelay`: how far apart (ms) edits can be and still undo together. */
  delay: number;
}

/**
 * Where an edit goes in the undo history: `"join"` undoes it with the edit before it, wherever each
 * is; `"split"` starts an undo step; `"nearby"` joins it to the edit before when that one is close
 * by in place and time, as ProseMirror groups edits.
 */
export type UndoGrouping = (edit: UndoEdit) => "join" | "split" | "nearby";

const ungroupedKey = new PluginKey<true>("historyUngrouped");

/**
 * Whether `tr` is an edit of someone's own for a grouping to place: not a remote one, an undo, or one
 * the history skips; not an IME's text, which prosemirror-history keeps one step per composition; nor
 * one appended to another, which it keeps in that one's step, or one left to it (`history.ungrouped`).
 */
const placed = (tr: Transaction, state: EditorState) =>
  tr.docChanged &&
  !isRemoteTransaction(tr, state) &&
  !skipsHistory(tr) &&
  !isHistoryTransaction(tr) &&
  imeCompositionOf(tr) === null &&
  !tr.getMeta(ungroupedKey) &&
  !tr.getMeta("appendedTransaction");

/** Whether every step of `tr` types or deletes text inside one line, changing no block and no mark. */
function isTyping(tr: Transaction): boolean {
  return tr.steps.every((step, i) => {
    if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd) return false;
    const doc = tr.docs[i];
    if (!doc) return false;
    const $from = doc.resolve(step.from);
    // A closed slice that fits a line holds inline nodes only, so its first tells.
    const inline = step.slice.content.firstChild?.isInline ?? true;
    return inline && $from.parent.inlineContent && $from.sameParent(doc.resolve(step.to));
  });
}

/**
 * Whether `tr` types a space after a word. The space may come with marks the same keystroke set (an
 * autolink on the word before it).
 */
function typesSpaceAfterWord(tr: Transaction, state: EditorState): boolean {
  const [step, ...rest] = tr.steps;
  if (rest.some((s) => !(s instanceof AddMarkStep || s instanceof RemoveMarkStep))) return false;
  if (!(step instanceof ReplaceStep) || step.from !== step.to || step.slice.content.childCount !== 1) return false;
  const typed = step.slice.content.firstChild;
  return !!typed?.isText && /^\s/.test(typed.text ?? "") && /\S$/.test(state.doc.textBetween(Math.max(0, step.from - 1), step.from));
}

/** Options for `history`. */
export interface HistoryOptions {
  /** How many undo steps are kept. Defaults to 200. */
  depth?: number | undefined;
  /** How far apart (ms) edits can be and still undo together. Defaults to 500. */
  newGroupDelay?: number | undefined;
  /** What one undo takes back: one of `history.grouping`, or a grouping of your own. Defaults to `history.grouping.nearby`. */
  group?: UndoGrouping | undefined;
}

const lastEdit = new PluginKey<Transaction | null>("lastEdit");

/** What `history.join` marks: an edit undone with the one before it. */
const joined = Effect.define<true>({ name: "historyJoin" });

/** What `history.isolate` marks: an edit that starts an undo step, which an edit before it can't join. */
const isolated = Effect.define<true>({ name: "historyIsolate" });

/**
 * The undo steps, each as how many of prosemirror-history's events it takes back, latest last, and
 * whether the latest step is open for an edit `history.join` marks.
 */
interface UndoSteps {
  done: readonly number[];
  undone: readonly number[];
  open: boolean;
}

const undoSteps = new PluginKey<UndoSteps>("undoSteps");

/** `steps`, oldest first, holding `events` in all: the history drops its oldest events past its depth. */
function holding(steps: readonly number[], events: number): readonly number[] {
  let extra = steps.reduce((sum, n) => sum + n, 0) - events;
  if (extra === 0) return steps;
  if (extra < 0) return [...Array.from({ length: -extra }, () => 1), ...steps];
  const kept = [...steps];
  while (extra > 0 && kept.length) {
    const first = kept[0] ?? 0;
    if (first > extra) kept[0] = first - extra;
    else kept.shift();
    extra -= first;
  }
  return kept;
}

/** Moves the latest step of `from`, `events` long, onto `to`: an undo or a redo. */
function moveStep(from: readonly number[], to: readonly number[], events: number): [readonly number[], readonly number[]] {
  const left = [...from];
  let taken = 0;
  while (taken < events && left.length) taken += left.pop() ?? 0;
  return [left, [...to, events]];
}

/**
 * prosemirror-history records its events; this plugin groups them into undo steps. An event it
 * starts closes the previous step, unless `history.join` marked its edit and that step is still open;
 * an undo or a redo takes a whole step. With no edits joined, a step is an event.
 */
const stepsPlugin = new Plugin<UndoSteps>({
  key: undoSteps,
  state: {
    init: (_, state) => ({ done: holding([], undoDepth(state)), undone: holding([], redoDepth(state)), open: false }),
    apply(tr, steps, oldState, newState) {
      const before = undoDepth(oldState);
      const after = undoDepth(newState);
      const isolates = Effect.valuesOf(tr, isolated).length > 0;
      if (before === after && redoDepth(oldState) === redoDepth(newState) && !isolates) return steps;
      let { done, undone, open } = steps;
      if (isHistoryTransaction(tr)) {
        if (after < before) [done, undone] = moveStep(done, undone, before - after);
        else if (after > before) [undone, done] = moveStep(undone, done, after - before);
        open = false;
      } else {
        if (isolates) open = false;
        // A new event: one more, or, past the depth, fewer once the oldest are dropped.
        if (after !== before && tr.docChanged && !skipsHistory(tr)) {
          const top = done.at(-1);
          const joins = open && top !== undefined && Effect.valuesOf(tr, joined).length > 0;
          done = joins ? [...done.slice(0, -1), top + 1] : [...done, 1];
          open = true;
        }
      }
      return { done: holding(done, after), undone: holding(undone, redoDepth(newState)), open };
    },
  },
});

/** Undo or redo the latest step, each of its events, as one transaction. */
const stepCommand =
  (redo: boolean): Command =>
  (state, dispatch, view) => {
    if (!mode.isEditable(state)) return false;
    const run = redo ? historyRedo : historyUndo;
    const events = undoSteps.getState(state)?.[redo ? "undone" : "done"].at(-1) ?? 1;
    return events > 1 ? Command.sequence(...Array.from({ length: events }, () => run))(state, dispatch, view) : run(state, dispatch, view);
  };

/** Where `group` places each recorded edit: a split starts an undo step, a join keeps it in the last. */
const placeEdits = (group: UndoGrouping, delay: number) =>
  union(
    plugin.of(
      new Plugin<Transaction | null>({
        key: lastEdit,
        state: {
          init: () => null,
          apply: (tr, last, state) => (placed(tr, state) ? tr : last),
        },
      }),
    ),
    dispatchFilter.of((tr, state) => {
      if (!placed(tr, state)) return tr;
      const place = group({ tr, state, previous: lastEdit.getState(state) ?? null, delay });
      return place === "join" ? history.join(tr) : place === "split" ? history.isolate(tr) : tr;
    }),
  );

// Made once for each set of options, so the feature added twice adds the same parts.
const historyParts = sameFor(
  (
    depth: Exclude<HistoryOptions["depth"], undefined>,
    newGroupDelay: Exclude<HistoryOptions["newGroupDelay"], undefined>,
    group: Exclude<HistoryOptions["group"], undefined>,
  ): Extension =>
    union(
      // In this order: the steps read the events the history has just recorded.
      plugin.of([pmHistory({ depth, newGroupDelay }), stepsPlugin]),
      historyTransaction.of(isHistoryTransaction),
      undo.handler.of(stepCommand(false)),
      redo.handler.of(stepCommand(true)),
      group === history.grouping.nearby ? union() : placeEdits(group, newGroupDelay),
    ),
);

/**
 * Undo and redo: prosemirror-history's, run by core's `undo` (⌘Z) and `redo` (⌘⇧Z, ⌘Y) in a mode
 * that edits, and known as such (`isUndoRedo`), grouped as `group` says. Backspace right after a
 * Markdown shortcut taking the shortcut back is core's, with the input rules (`inputRule.of`), so
 * it works without a history too.
 */
export function history({ depth = 200, newGroupDelay = 500, group = history.grouping.nearby }: HistoryOptions = {}): Extension {
  return historyParts(depth, newGroupDelay, group);
}

/**
 * Start an undo step with `tr`: prosemirror-history's `closeHistory`, as Wordgard's `history.isolate`.
 * To close the step after an edit, dispatch an empty transaction so marked. Returns `tr`.
 */
history.isolate = (tr: Transaction): Transaction => closeHistory(Effect.add(tr, isolated.of(true)));

/**
 * Undo `tr` with the edit before it, wherever each is and however long after it comes: what
 * `history.grouping.burst` does to quick edits. After an undo, or a `history.isolate`, there is no
 * step to join, and `tr` starts one. Marked with an effect of its own, never prosemirror-history's
 * IME `composition` meta, which stays the view's. Returns `tr`.
 */
history.join = (tr: Transaction): Transaction => Effect.add(tr, joined.of(true));

/**
 * Leave `tr` where prosemirror-history's own grouping puts it, which `history`'s `group` doesn't
 * change: an edit that follows on from the one before it, such as the suggest mode's record of an
 * IME's text. Returns `tr`.
 */
history.ungrouped = (tr: Transaction): Transaction => tr.setMeta(ungroupedKey, true);

/** Keep `tr` out of the undo history, as every history reads it (`addToHistory: false`). Returns `tr`. */
history.skip = skipHistory;

/** How many undo steps `state` has. */
history.undoDepth = (state: EditorState): number => undoSteps.getState(state)?.done.length ?? undoDepth(state);

/** How many redo steps `state` has. */
history.redoDepth = (state: EditorState): number => undoSteps.getState(state)?.undone.length ?? redoDepth(state);

/** The undo groupings `history` comes with, for `HistoryOptions.group`. */
history.grouping = {
  /** Edits in quick succession at the same place, as ProseMirror groups them. */
  nearby: () => "nearby",
  /**
   * Every edit in quick succession, wherever it is: the typing and the formatting between it, as a
   * chat box undoes a message's last burst.
   */
  burst: ({ tr, previous, delay }) => (previous && tr.time - previous.time <= delay ? "join" : "split"),
  /**
   * Quick typing alone; every other edit (a block's structure, a mark, a paste) is a step of its own,
   * as a page undoes each Backspace that lifts a list item.
   */
  typing: ({ tr, previous }) => (previous && isTyping(previous) && isTyping(tr) ? "nearby" : "split"),
  /** Typing a word at a time: a space typed after a word starts a step, so the word before it is one of its own. */
  word: ({ tr, state }) => (typesSpaceAfterWord(tr, state) ? "split" : "nearby"),
} as const satisfies Record<string, UndoGrouping>;
