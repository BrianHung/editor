import { addEffects, defineEffect, effectOf, isRemoteTransaction } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { insertMention } from "./commands";
import { type DateOptions, formatLongDate, toISODate } from "./dates";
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

/** A mention of a day, given as ISO 8601: `kind: "date"`, the day as its `date` and id, and the day written out as its label. */
export const dateMention = (date: string, { locale }: Pick<DateOptions, "locale"> = {}): MentionAttrs => ({
  id: date,
  kind: "date",
  label: formatLongDate(date, { locale }),
  date,
});

/** The date mention whose picker is open, if any. */
export const datePickerOf = (state: EditorState): DatePicker | null => {
  const pos = key.getState(state);
  if (pos == null) return null;
  const node = state.doc.nodeAt(pos);
  return isDateMention(node) ? { pos, date: mentionAttrsOf(node).date ?? "" } : null;
};

/** Open the date picker on the date mention at `pos`. */
export const openDatePicker =
  (pos: number): Command =>
  (state, dispatch) => {
    if (key.getState(state) === undefined || !isDateMention(state.doc.nodeAt(pos))) return false;
    dispatch?.(addEffects(state.tr, setOpen.of(pos)));
    return true;
  };

/** Close the date picker. */
export const closeDatePicker = (): Command => (state, dispatch) => {
  if (key.getState(state) == null) return false;
  dispatch?.(addEffects(state.tr, setOpen.of(null)));
  return true;
};

/** Point the date mention at `pos` at another day, given as ISO 8601; its label is the day written out. */
export const setMentionDate =
  (pos: number, date: string, { locale }: Pick<DateOptions, "locale"> = {}): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (!isDateMention(node)) return false;
    dispatch?.(state.tr.setNodeMarkup(pos, null, { ...node.attrs, ...dateMention(date, { locale }) }));
    return true;
  };

/** Options for `insertDateMention`. */
export interface InsertDateMentionOptions extends Pick<DateOptions, "locale"> {
  /** The day, as ISO 8601. Default: today. */
  date?: string;
  /** What it replaces, as `insertMention` takes it: a completion's `@query`. Default: the selection. */
  range?: { from: number; to: number };
  /** Open the picker on it once it is in. Default false. */
  open?: boolean;
}

/** Put a mention of a day in, followed by a space, as `insertMention` does; `/date` opens the picker on today. */
export const insertDateMention =
  ({ date, range, open = false, locale }: InsertDateMentionOptions = {}): Command =>
  (state, dispatch) => {
    const from = range?.from ?? state.selection.from;
    // Today when the command runs, not when it was made: a menu makes its commands once.
    return insertMention(dateMention(date ?? toISODate(new Date()), { locale }), range)(
      state,
      dispatch && ((tr) => dispatch(open && key.getState(state) !== undefined ? addEffects(tr, setOpen.of(from)) : tr)),
    );
  };

/** A click on a date mention opens its picker. Selectable or not, the cursor goes after it, where Escape and a pick leave it. */
function openOnClick(view: EditorView, _pos: number, node: Node, nodePos: number, _event: MouseEvent, direct: boolean): boolean {
  if (!direct || !view.editable || !isDateMention(node)) return false;
  view.dispatch(addEffects(view.state.tr.setSelection(TextSelection.create(view.state.doc, nodePos + node.nodeSize)), setOpen.of(nodePos)));
  return true;
}

/**
 * Tracks the date mention whose picker is open. A click on a date mention, or Enter while one is
 * the selected node, opens it, where the text can be edited; it closes when the mention goes or the
 * selection moves.
 */
export const datePickerPlugin = () =>
  new Plugin<number | null>({
    key,
    state: {
      init: () => null,
      apply(tr, pos, _old, state) {
        const set = effectOf(tr, setOpen);
        if (set !== undefined) return set;
        if (pos == null) return pos;
        // A change to the mention's own attributes (a new day) maps its start to itself; anything else there closes it.
        const at = tr.mapping.map(pos);
        const node = state.doc.nodeAt(at);
        if (!isDateMention(node)) return null;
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
        const { selection } = view.state;
        if (event.key !== "Enter" || !view.editable || !(selection instanceof NodeSelection) || !isDateMention(selection.node)) return false;
        return openDatePicker(selection.from)(view.state, view.dispatch);
      },
    },
  });
