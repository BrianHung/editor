import { addEffects, defineEffect, effectOf, isRemoteTransaction } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { insertMention } from "./commands";
import { dateLabel, fromISODate, toISODate } from "./dates";
import { type MentionAttrs, mentionAttrsOf } from "./schema";

/** The date mention whose picker is open: where it is and its day. */
export interface DatePicker {
  pos: number;
  /** Its day, as ISO 8601. */
  date: string;
}

/** Opens the picker on the date mention at a position, or with `null` closes it. */
const setOpen = defineEffect<number | null>();

const key = new PluginKey<number | null>("date-picker");

/** Whether a node is a mention of a day. */
export const isDateMention = (node: Node | null | undefined): node is Node =>
  node?.type.name === "mention" && node.attrs.kind === "date" && typeof node.attrs.date === "string";

/**
 * A mention of a day, given as ISO 8601: `kind: "date"`, the day as its `date` and id, and as its
 * label the day written out in English ("December 25, 2026", `dateLabel`), which is its plain text
 * whoever wrote it. Null when `date` isn't an ISO day.
 */
export const dateMention = (date: string): MentionAttrs | null => (fromISODate(date) ? { id: date, kind: "date", label: dateLabel(date), date } : null);

/** Whether the editor keeps a date picker's state: it has `defineMentions()`. */
export const hasDatePicker = (state: EditorState): boolean => key.getState(state) !== undefined;

/** The date mention whose picker is open, if any. */
export const datePickerOf = (state: EditorState): DatePicker | null => {
  const pos = key.getState(state);
  const node = pos == null ? null : state.doc.nodeAt(pos);
  const date = node && isDateMention(node) ? mentionAttrsOf(node).date : null;
  return pos != null && date ? { pos, date } : null;
};

/** Open the date picker on the date mention at `pos`. */
export const openDatePicker =
  (pos: number): Command =>
  (state, dispatch) => {
    if (!hasDatePicker(state) || !isDateMention(state.doc.nodeAt(pos))) return false;
    dispatch?.(addEffects(state.tr, setOpen.of(pos)));
    return true;
  };

/** Close the date picker. */
export const closeDatePicker = (): Command => (state, dispatch) => {
  if (key.getState(state) == null) return false;
  dispatch?.(addEffects(state.tr, setOpen.of(null)));
  return true;
};

/** Point the date mention at `pos` at another day, given as ISO 8601. Doesn't apply to a day that isn't one. */
export const setMentionDate =
  (pos: number, date: string): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    const attrs = dateMention(date);
    if (!isDateMention(node) || !attrs) return false;
    dispatch?.(state.tr.setNodeMarkup(pos, null, { ...node.attrs, ...attrs }));
    return true;
  };

/** Options for `insertDateMention`. */
export interface InsertDateMentionOptions {
  /** The day, as ISO 8601. Default: today. */
  date?: string;
  /** What it replaces, as `insertMention` takes it: a completion's `@query`. Default: the selection. */
  range?: { from: number; to: number };
  /** Open the picker on it once it is in. Default false. */
  open?: boolean;
}

/** Put a mention of a day in, followed by a space, as `insertMention` does; `/date` opens the picker on today. */
export const insertDateMention =
  ({ date, range, open = false }: InsertDateMentionOptions = {}): Command =>
  (state, dispatch) => {
    // Today when the command runs, not when it was made: a menu makes its commands once.
    const attrs = dateMention(date ?? toISODate(new Date()));
    if (!attrs) return false;
    const from = range?.from ?? state.selection.from;
    return insertMention(attrs, range)(state, dispatch && ((tr) => dispatch(open && hasDatePicker(state) ? addEffects(tr, setOpen.of(from)) : tr)));
  };

/** A click on a date mention opens its picker. Selectable or not, the cursor goes after it, where Escape and a pick leave it. */
function openOnClick(view: EditorView, _pos: number, node: Node, nodePos: number, _event: MouseEvent, direct: boolean): boolean {
  if (!direct || !view.editable || !isDateMention(node)) return false;
  view.dispatch(addEffects(view.state.tr.setSelection(TextSelection.create(view.state.doc, nodePos + node.nodeSize)), setOpen.of(nodePos)));
  return true;
}

/** The date mention the keys act on: the selected one, or one right beside an empty cursor (the one before first). */
function dateMentionAtCursor(state: EditorState): number | null {
  const { selection } = state;
  if (selection instanceof NodeSelection) return isDateMention(selection.node) ? selection.from : null;
  if (!selection.empty) return null;
  const { $from } = selection;
  if (isDateMention($from.nodeBefore)) return $from.pos - $from.nodeBefore.nodeSize;
  return isDateMention($from.nodeAfter) ? $from.pos : null;
}

/**
 * Where `pos` in `tr.before` is in `tr.doc`, found from where the two documents differ rather than
 * from the steps. A binding that writes another peer's edit as one step over the whole document
 * (y-prosemirror does) maps every position in it to an end; the documents themselves still agree
 * outside the edit. Null when `pos` is inside what changed.
 */
function mapByDiff(pos: number, tr: Transaction): number | null {
  const before = tr.before.content;
  const after = tr.doc.content;
  const start = before.findDiffStart(after);
  if (start === null || pos < start) return pos;
  const end = before.findDiffEnd(after);
  return end && pos >= end.a ? pos + end.b - end.a : null;
}

/** The positions of the date mentions of `date` in `doc`, in order. */
function mentionsOf(doc: Node, date: string): number[] {
  const found: number[] = [];
  doc.descendants((node, pos) => {
    if (isDateMention(node) && node.attrs.date === date) found.push(pos);
  });
  return found;
}

/**
 * Where the open mention at `pos` is after `tr`, or null when it went: by the steps' mapping; else
 * by where the documents differ; else, when another peer's edits on both sides of it make it look
 * changed, as the same one of the mentions of its day, if there are as many of them as before.
 */
function follow(pos: number, tr: Transaction): number | null {
  // Text typed just before it moves it on (1); a new day for it replaces it, which keeps its start (-1).
  for (const assoc of [1, -1]) {
    const mapped = tr.mapping.map(pos, assoc);
    if (isDateMention(tr.doc.nodeAt(mapped))) return mapped;
  }
  const diffed = mapByDiff(pos, tr);
  if (diffed !== null && isDateMention(tr.doc.nodeAt(diffed))) return diffed;
  const node = tr.before.nodeAt(pos);
  if (!isDateMention(node)) return null;
  const before = mentionsOf(tr.before, node.attrs.date);
  const after = mentionsOf(tr.doc, node.attrs.date);
  return before.length === after.length ? (after[before.indexOf(pos)] ?? null) : null;
}

/**
 * Tracks the date mention whose picker is open. A click on a date mention, Enter while one is the
 * selected node, or Alt+↓ beside one (the key a date field opens its calendar with, which works when
 * mentions aren't selectable) opens it, where the text can be edited; it closes when the mention
 * goes or the selection moves away from it here.
 */
export const datePickerPlugin = () =>
  new Plugin<number | null>({
    key,
    state: {
      init: () => null,
      apply(tr, pos, _old, state) {
        const set = effectOf(tr, setOpen);
        if (set !== undefined) return set;
        if (pos == null || (!tr.docChanged && !tr.selectionSet)) return pos;
        const at = tr.docChanged ? follow(pos, tr) : pos;
        const node = at === null ? null : state.doc.nodeAt(at);
        if (at === null || !node) return null;
        // A local move of the selection away from it (a click elsewhere, a key) closes it; another
        // peer's edit doesn't, nor the browser putting the cursor beside it as it is clicked.
        const { selection } = state;
        const beside = selection.empty
          ? selection.head === at || selection.head === at + node.nodeSize
          : selection.from === at && selection.to === at + node.nodeSize;
        if (tr.selectionSet && !beside && !isRemoteTransaction(tr, state)) return null;
        return at;
      },
    },
    props: {
      handleClickOn: openOnClick,
      // A click soon after another on the same spot is a double click to ProseMirror; it opens it too.
      handleDoubleClickOn: openOnClick,
      handleKeyDown(view, event) {
        const selected = event.key === "Enter" && view.state.selection instanceof NodeSelection;
        const opener = event.key === "ArrowDown" && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
        if (!view.editable || !(selected || opener)) return false;
        const pos = dateMentionAtCursor(view.state);
        return pos !== null && openDatePicker(pos)(view.state, view.dispatch);
      },
    },
  });
