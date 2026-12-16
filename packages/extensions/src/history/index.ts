import { skipsHistory, definePlugin, facets, historyTransactions, isEditable, isRemoteTransaction, redo, undo, union } from "@editor-components/core";
import type { EditorState, Transaction } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from "prosemirror-transform";
import { closeHistory, history, isHistoryTransaction, redo as historyRedo, undo as historyUndo } from "prosemirror-history";

/** Options for `defineHistory`. */
export interface HistoryOptions {
  /** How many undo steps are kept. */
  depth?: number | undefined;
  /** Edits closer together than this (ms) undo as one. */
  newGroupDelay?: number | undefined;
  /** Undo takes back a word typed at a time, with the space before it, not a whole burst of typing. Default false. */
  groupWords?: boolean | undefined;
}

/**
 * A space typed after a word starts an undo step: the word before it is one of its own. The space may
 * come with marks the same keystroke set (an autolink on the word before it).
 */
function closeAtWord(tr: Transaction, state: EditorState): Transaction {
  if (isRemoteTransaction(tr, state) || skipsHistory(tr)) return tr;
  const [step, ...rest] = tr.steps;
  if (rest.some((s) => !(s instanceof AddMarkStep || s instanceof RemoveMarkStep))) return tr;
  if (!(step instanceof ReplaceStep) || step.from !== step.to || step.slice.content.childCount !== 1) return tr;
  const typed = step.slice.content.firstChild;
  if (!typed?.isText || !/^\s/.test(typed.text ?? "") || !/\S$/.test(state.doc.textBetween(Math.max(0, step.from - 1), step.from))) return tr;
  return closeHistory(tr);
}

/**
 * Undo and redo: prosemirror-history's, run by core's `undo` (⌘Z) and `redo` (⌘⇧Z, ⌘Y) in a mode
 * that edits, and known as such (`isHistoryTransaction`). Backspace right after a Markdown shortcut
 * taking the shortcut back is core's, with the input rules (`defineInputRule`), so it works without
 * a history too.
 */
export function defineHistory({ depth = 200, newGroupDelay = 500, groupWords = false }: HistoryOptions = {}) {
  return union(
    definePlugin(history({ depth, newGroupDelay })),
    historyTransactions.of(isHistoryTransaction),
    undo.handler((state, dispatch) => isEditable(state) && historyUndo(state, dispatch)),
    redo.handler((state, dispatch) => isEditable(state) && historyRedo(state, dispatch)),
    groupWords ? facets.dispatchFilters.of(closeAtWord) : union(),
  );
}
