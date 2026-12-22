import { dispatchFilter, mode, plugins, redo, undo, union, type Extension } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { historyTransaction, imeCompositionOf, skipHistory, skipsHistory, sameFor } from "@editor-components/core/internal";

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

/** The edit the history recorded last, and the run of joined edits it is in. */
interface LastEdit {
  tr: Transaction | null;
  run: number;
}

const lastEdit = new PluginKey<LastEdit>("lastEdit");

/**
 * The IME composition number prosemirror-history reads for edits of run `run`. It has no public way
 * to put an edit in the step before it wherever each is: it joins one to the step before only when
 * it is next to it, or when both carry the same composition number. So a grouping that joins
 * (`"join"`, as `history.grouping.burst` does) gives its runs numbers no view gives (the view counts
 * up from 1). This is the one meta of prosemirror-history's that the packages set, and only a
 * grouping that joins sets it; `docs/upstream/prosemirror-history-join.md` proposes `joinHistory`
 * in its place.
 */
const runComposition = (run: number) => -2 - run;

/**
 * Where `group` places each recorded edit: a split starts an undo step, a join keeps it in the last.
 * Only a grouping that `joins` numbers its runs, so that a join finds the run before it.
 */
const placeEdits = (group: UndoGrouping, delay: number, joins: boolean) =>
  union(
    plugins.of(
      new Plugin<LastEdit>({
        key: lastEdit,
        state: {
          init: () => ({ tr: null, run: 0 }),
          apply(tr, last, state) {
            if (!placed(tr, state)) return last;
            const composition: unknown = tr.getMeta("composition");
            return { tr, run: typeof composition === "number" && composition < -1 ? -2 - composition : last.run };
          },
        },
      }),
    ),
    dispatchFilter.of((tr, state) => {
      const last = lastEdit.getState(state);
      if (!last || !placed(tr, state)) return tr;
      const place = group({ tr, state, previous: last.tr, delay });
      if (place === "nearby") return tr;
      if (place === "join") return tr.setMeta("composition", runComposition(last.run));
      return joins ? history.isolate(tr).setMeta("composition", runComposition(last.run + 1)) : history.isolate(tr);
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
      plugins.of(pmHistory({ depth, newGroupDelay })),
      historyTransaction.of(isHistoryTransaction),
      undo.handlers.of((state, dispatch) => mode.isEditable(state) && historyUndo(state, dispatch)),
      redo.handlers.of((state, dispatch) => mode.isEditable(state) && historyRedo(state, dispatch)),
      group === history.grouping.nearby ? union() : placeEdits(group, newGroupDelay, !neverJoins.has(group)),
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
history.isolate = (tr: Transaction): Transaction => closeHistory(tr);

/**
 * Leave `tr` where prosemirror-history's own grouping puts it, which `history`'s `group` doesn't
 * change: an edit that follows on from the one before it, such as the suggest mode's record of an
 * IME's text. Returns `tr`.
 */
history.ungrouped = (tr: Transaction): Transaction => tr.setMeta(ungroupedKey, true);

/** Keep `tr` out of the undo history, as every history reads it (`addToHistory: false`). Returns `tr`. */
history.skip = skipHistory;

/** How many undo steps `state` has. */
history.undoDepth = (state: EditorState): number => undoDepth(state);

/** How many redo steps `state` has. */
history.redoDepth = (state: EditorState): number => redoDepth(state);

/** The groupings `history` comes with that never join distant edits, so never number their runs. */
const neverJoins = new Set<UndoGrouping>();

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

neverJoins.add(history.grouping.typing).add(history.grouping.word);
