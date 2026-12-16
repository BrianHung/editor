import { skipsHistory, definePlugin, facets, historyTransactions, isEditable, isRemoteTransaction, redo, undo, union } from "@editor-components/core";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { AddMarkStep, RemoveMarkStep, ReplaceStep } from "prosemirror-transform";
import { closeHistory, history, isHistoryTransaction, redo as historyRedo, undo as historyUndo } from "prosemirror-history";

/**
 * What one undo takes back:
 * - `"nearby"`: edits in quick succession at the same place, as ProseMirror groups them.
 * - `"burst"`: every edit in quick succession, wherever it is: the typing and the formatting
 *   between it, as a chat box undoes a message's last burst.
 * - `"typing"`: quick typing alone; every other edit (a block's structure, a mark, a paste) is a
 *   step of its own, as a page undoes each Backspace that lifts a list item.
 * - `"word"`: typing a word at a time, with the space before it.
 */
export type UndoGrouping = "nearby" | "burst" | "typing" | "word";

/** Options for `defineHistory`. */
export interface HistoryOptions {
  /** How many undo steps are kept. */
  depth?: number | undefined;
  /** How far apart (ms) edits can be and still undo together. Default 500. */
  newGroupDelay?: number | undefined;
  /** What one undo takes back. Default `"nearby"`. */
  group?: UndoGrouping | undefined;
}

/** Whether `tr` is someone's own edit, for the history to record: not a remote one, an undo, or one it skips. */
const recorded = (tr: Transaction, state: EditorState) => tr.docChanged && !isRemoteTransaction(tr, state) && !skipsHistory(tr) && !isHistoryTransaction(tr);

/**
 * A space typed after a word starts an undo step: the word before it is one of its own. The space may
 * come with marks the same keystroke set (an autolink on the word before it).
 */
function closeAtWord(tr: Transaction, state: EditorState): Transaction {
  if (!recorded(tr, state)) return tr;
  const [step, ...rest] = tr.steps;
  if (rest.some((s) => !(s instanceof AddMarkStep || s instanceof RemoveMarkStep))) return tr;
  if (!(step instanceof ReplaceStep) || step.from !== step.to || step.slice.content.childCount !== 1) return tr;
  const typed = step.slice.content.firstChild;
  if (!typed?.isText || !/^\s/.test(typed.text ?? "") || !/\S$/.test(state.doc.textBetween(Math.max(0, step.from - 1), step.from))) return tr;
  return closeHistory(tr);
}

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

/** Whether the last edit recorded was typing, so the next typing may join it. */
const typedLast = new PluginKey<boolean>("typedLast");

/** Every edit but typing is a step of its own, and typing after one starts another. */
const separateAllButTyping = union(
  definePlugin(
    new Plugin({
      key: typedLast,
      state: { init: () => false, apply: (tr, typed, state) => (recorded(tr, state) ? isTyping(tr) : typed) },
    }),
  ),
  facets.dispatchFilters.of((tr, state) => (recorded(tr, state) && !(isTyping(tr) && typedLast.getState(state)) ? closeHistory(tr) : tr)),
);

/** The burst the last edit recorded was in, and when it was made. */
const lastBurst = new PluginKey<{ id: number; time: number }>("lastBurst");

/**
 * Edits less than `delay` apart share a burst, wherever each is. prosemirror-history merges the
 * edits that carry one `composition` meta, as it does an IME's; a burst's id is below -1, which an
 * IME's (counted up from 1) and the history's own reset (-1) never are.
 */
const groupBursts = (delay: number) =>
  union(
    definePlugin(
      new Plugin({
        key: lastBurst,
        state: {
          init: () => ({ id: -2, time: 0 }),
          apply: (tr, last) => {
            const id: unknown = tr.getMeta("composition");
            return typeof id === "number" && id < -1 ? { id, time: tr.time } : last;
          },
        },
      }),
    ),
    facets.dispatchFilters.of((tr, state) => {
      const last = lastBurst.getState(state);
      if (!last || !recorded(tr, state) || tr.getMeta("composition") != null) return tr;
      return tr.setMeta("composition", tr.time - last.time > delay ? last.id - 1 : last.id);
    }),
  );

/**
 * Undo and redo: prosemirror-history's, run by core's `undo` (⌘Z) and `redo` (⌘⇧Z, ⌘Y) in a mode
 * that edits, and known as such (`isHistoryTransaction`), grouped as `group` says. Backspace right
 * after a Markdown shortcut taking the shortcut back is core's, with the input rules
 * (`defineInputRule`), so it works without a history too.
 */
export function defineHistory({ depth = 200, newGroupDelay = 500, group = "nearby" }: HistoryOptions = {}) {
  return union(
    definePlugin(history({ depth, newGroupDelay })),
    historyTransactions.of(isHistoryTransaction),
    undo.handler((state, dispatch) => isEditable(state) && historyUndo(state, dispatch)),
    redo.handler((state, dispatch) => isEditable(state) && historyRedo(state, dispatch)),
    group === "word"
      ? facets.dispatchFilters.of(closeAtWord)
      : group === "typing"
        ? separateAllButTyping
        : group === "burst"
          ? groupBursts(newGroupDelay)
          : union(),
  );
}
