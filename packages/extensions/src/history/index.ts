import { dispatchFilter, isEditable, plugins, redo, undo, union } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { historyTransactions, setUndoGroup, skipsHistory, undoGroupOf } from "@editor-components/core/internal";

import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from "prosemirror-transform";
import { closeHistory, history as pmHistory, isHistoryTransaction as isHistoryStep, redo as historyRedo, undo as historyUndo } from "prosemirror-history";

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

/**
 * Whether `tr` is an edit of someone's own for a grouping to place: not a remote one, an undo, or one
 * the history skips, nor one appended to another, which prosemirror-history keeps in that one's step.
 */
const placed = (tr: Transaction, state: EditorState) =>
  tr.docChanged && !isRemoteTransaction(tr, state) && !skipsHistory(tr) && !isHistoryStep(tr) && !tr.getMeta("appendedTransaction");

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

/** The undo groupings `history` comes with, for `HistoryOptions.group`. */
export const undoGrouping = {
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

/** Options for `history`. */
export interface HistoryOptions {
  /** How many undo steps are kept. */
  depth?: number | undefined;
  /** How far apart (ms) edits can be and still undo together. Default 500. */
  newGroupDelay?: number | undefined;
  /** What one undo takes back: one of `undoGrouping`, or a grouping of your own. Default `undoGrouping.nearby`. */
  group?: UndoGrouping | undefined;
}

/** The edit the history recorded last, and the undo group it is in. */
interface LastEdit {
  tr: Transaction | null;
  group: number;
}

const lastEdit = new PluginKey<LastEdit>("lastEdit");

/**
 * Where `group` places each recorded edit: a split closes the history's step, a join puts the edit
 * in the undo group of the one before it, a fresh group for the first edit of a step.
 */
const placeEdits = (group: UndoGrouping, delay: number) =>
  union(
    plugins.of(
      new Plugin({
        key: lastEdit,
        state: {
          init: (): LastEdit => ({ tr: null, group: 0 }),
          apply: (tr, last, state) => (placed(tr, state) ? { tr, group: undoGroupOf(tr) ?? last.group } : last),
        },
      }),
    ),
    dispatchFilter.of((tr, state) => {
      const last = lastEdit.getState(state);
      if (!last || !placed(tr, state)) return tr;
      const place = group({ tr, state, previous: last.tr, delay });
      if (place === "nearby") return tr;
      return place === "join" ? setUndoGroup(tr, last.group) : setUndoGroup(closeHistory(tr), last.group + 1);
    }),
  );

/**
 * Undo and redo: prosemirror-history's, run by core's `undo` (⌘Z) and `redo` (⌘⇧Z, ⌘Y) in a mode
 * that edits, and known as such (`isUndoRedo`), grouped as `group` says. Backspace right after a
 * Markdown shortcut taking the shortcut back is core's, with the input rules (`inputRule.of`), so
 * it works without a history too.
 */
export function history({ depth = 200, newGroupDelay = 500, group = undoGrouping.nearby }: HistoryOptions = {}) {
  return union(
    plugins.of(pmHistory({ depth, newGroupDelay })),
    historyTransactions.of(isHistoryStep),
    undo.handler((state, dispatch) => isEditable(state) && historyUndo(state, dispatch)),
    redo.handler((state, dispatch) => isEditable(state) && historyRedo(state, dispatch)),
    group === undoGrouping.nearby ? union() : placeEdits(group, newGroupDelay),
  );
}
