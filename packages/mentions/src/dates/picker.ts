import { addEffects, changedMapping, defineEffect, effectOf, isRemoteTransaction } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { insertMention, type MentionAttrs } from "@editor-components/mentions";
import { type DateFormat, type DateValue, dateLabel, dayAndTime, isDateFormat, normalizeDate, toISODate, toISODateTime } from "./dates";

/** The date mention whose picker is open: where it is, and what it holds. */
export interface DatePicker extends Required<DateValue> {
  pos: number;
}

/** Opens the picker on the date mention at a position, or with `null` closes it. */
const setOpen = defineEffect<number | null>({
  map: (pos, mapping) => {
    if (pos === null) return null;
    const moved = mapping.mapResult(pos, 1);
    return moved.deletedAfter ? undefined : moved.pos;
  },
});

const key = new PluginKey<number | null>("date-picker");

/** Whether a node is a mention of a day. */
export const isDateMention = (node: Node | null | undefined): node is Node =>
  node?.type.name === "mention" && node.attrs.kind === "date" && typeof node.attrs.date === "string";

/** What a date mention holds, from its attributes; null for a node that isn't one, or holds no date. */
export const dateValueOf = (node: Node | null | undefined): Required<DateValue> | null =>
  isDateMention(node)
    ? normalizeDate({
        date: node.attrs.date,
        end: typeof node.attrs.end === "string" ? node.attrs.end : null,
        timeZone: typeof node.attrs.timeZone === "string" ? node.attrs.timeZone : null,
        format: isDateFormat(node.attrs.format) ? node.attrs.format : null,
      })
    : null;

/**
 * A mention of a day or a time, or a range of either, given as ISO 8601 (`normalizeDate`):
 * `kind: "date"`, its `date`, `end`, `timeZone` and `format`; as its id the date, or a range as ISO
 * 8601 writes one (`2026-12-10/2026-12-12`); and as its label the date written out in English
 * ("December 25, 2026", `dateLabel`), which is its plain text whoever wrote it. Null when it isn't a date.
 */
export const dateMention = (value: string | DateValue): MentionAttrs | null => {
  const date = normalizeDate(value);
  if (!date) return null;
  return { id: date.end === null ? date.date : `${date.date}/${date.end}`, kind: "date", label: dateLabel(date), ...date };
};

/** Whether the editor keeps a date picker's state: it has `defineDateMentions()`. */
export const hasDatePicker = (state: EditorState): boolean => key.getState(state) !== undefined;

/** The date mention whose picker is open, if any. */
export const datePickerOf = (state: EditorState): DatePicker | null => {
  const pos = key.getState(state);
  const value = pos == null ? null : dateValueOf(state.doc.nodeAt(pos));
  return pos != null && value ? { pos, ...value } : null;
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
export const closeDatePicker: Command = (state, dispatch) => {
  if (key.getState(state) == null) return false;
  dispatch?.(addEffects(state.tr, setOpen.of(null)));
  return true;
};

/**
 * Point the date mention at `pos` at another day or time, or range: an ISO string, or a `DateValue`,
 * whose `end`, `timeZone` and `format` are kept when left out. Doesn't apply to a value that isn't a
 * date (`normalizeDate`).
 */
export const setMentionDate =
  (pos: number, value: string | DateValue): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    const old = dateValueOf(node);
    const attrs = old && dateMention(typeof value === "string" ? { ...old, date: value } : { ...old, ...value });
    if (!node || !attrs) return false;
    dispatch?.(state.tr.setNodeMarkup(pos, null, { ...node.attrs, ...attrs }));
    return true;
  };

/** A change a date picker makes to a date mention; see `changeMentionDate`. */
export type DateChange =
  /** The days picked on the calendar, as ISO days, keeping their times: `to` the end's, null for none, left out to keep it. */
  | { days: { from: string; to?: string | null } }
  /** A time, 24-hour (`"15:00"`), for the start (which takes the end with it) or the end, in the mention's time zone or the reader's. */
  | { time: string; of?: "start" | "end" }
  /** An end: on the start's day, an hour after it when it has a time; or none. */
  | { includeEnd: boolean }
  /** Times: 9:00 to the start, 10:00 to an end; or the days alone. */
  | { includeTime: boolean }
  /** How its days are written. */
  | { format: DateFormat | null }
  /** The time zone its times are in, keeping what the clock reads ("3:00 PM" stays 3:00 PM there); null for the reader's own. */
  | { timeZone: string | null };

const HOUR = 3_600_000;

/** `value` with `change` made, in its time zone or where the code runs; null when the change makes no date. */
function changed(value: Required<DateValue>, change: DateChange): DateValue | null {
  const zone = value.timeZone ?? undefined;
  const start = dayAndTime(value.date, zone);
  const end = value.end === null ? null : dayAndTime(value.end, zone);
  if (!start) return null;
  /** A day, or a day at a time in the zone. */
  const at = (day: string, time: string | null, timeZone = zone) => (time === null ? day : toISODateTime(day, time, { timeZone }));
  /** `value` with a new start and end, unless one of them didn't make a date. */
  const moved = (date: string | null, last: string | null | undefined) => (date === null || last === undefined ? null : { ...value, date, end: last });
  /** A time `ms` on from another, as the zone's clock reads then, across midnight or a daylight-saving change. */
  const later = (iso: string, ms: number) => {
    const point = dayAndTime(`${new Date(Date.parse(iso) + ms).toISOString().slice(0, 16)}Z`, zone);
    return (point && at(point.day, point.time)) ?? undefined;
  };
  if ("days" in change) {
    const { from, to } = change.days;
    const last = to === undefined ? value.end : to === null ? null : (at(to, end?.time ?? start.time) ?? undefined);
    return moved(at(from, start.time), last);
  }
  if ("time" in change) {
    if (start.time === null) return null;
    if (change.of === "end") return end ? moved(value.date, at(end.day, change.time) ?? undefined) : null;
    // A new start takes the end with it, as a calendar's event keeps its length.
    const date = at(start.day, change.time);
    return moved(date, date && value.end !== null ? later(value.end, Date.parse(date) - Date.parse(value.date)) : value.end);
  }
  if ("includeEnd" in change) {
    if (!change.includeEnd || start.time === null) return { ...value, end: change.includeEnd ? value.date : null };
    return moved(value.date, later(value.date, HOUR));
  }
  if ("includeTime" in change) {
    const timed = (point: { day: string; time: string | null }, clock: string) => (change.includeTime ? at(point.day, point.time ?? clock) : point.day);
    return moved(timed(start, "09:00"), end ? (timed(end, "10:00") ?? undefined) : null);
  }
  if ("format" in change) return { ...value, format: change.format };
  // The same clock times, in the new zone.
  const timeZone = change.timeZone ?? undefined;
  const next = moved(at(start.day, start.time, timeZone), end ? (at(end.day, end.time, timeZone) ?? undefined) : null);
  return next && { ...next, timeZone: change.timeZone };
}

/**
 * Change the date mention at `pos` as its picker does (`DateChange`): pick days on the calendar, set
 * a time, add or take off an end or times, pick a format or a time zone. Doesn't apply to what isn't
 * a date mention, nor to a change that makes no date (a time for a mention of days).
 */
export const changeMentionDate =
  (pos: number, change: DateChange): Command =>
  (state, dispatch) => {
    const value = dateValueOf(state.doc.nodeAt(pos));
    const next = value && changed(value, change);
    return !!next && setMentionDate(pos, next)(state, dispatch);
  };

/** Options for `insertDateMention`. */
export interface InsertDateMentionOptions {
  /** What it replaces, as `insertMention` takes it: a completion's `@query`. Default: the selection. */
  range?: { from: number; to: number };
  /** Open the picker on it once it is in. Default false. */
  open?: boolean;
}

/** Put a mention of `date`, a day or time or a range as ISO 8601, in, followed by a space, as `insertMention` does. */
export const insertDateMention =
  (date: string | DateValue, { range, open = false }: InsertDateMentionOptions = {}): Command =>
  (state, dispatch) => {
    const attrs = dateMention(date);
    if (!attrs) return false;
    const from = range?.from ?? state.selection.from;
    return insertMention(attrs, range)(state, dispatch && ((tr) => dispatch(open && hasDatePicker(state) ? addEffects(tr, setOpen.of(from)) : tr)));
  };

/** Put a mention of today in, with its picker open on it: the `/` menu's "Date". Today when it runs, not when a menu made it. */
export const insertToday: Command = (state, dispatch) => insertDateMention(toISODate(new Date()), { open: true })(state, dispatch);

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
    const mapped = changedMapping(tr).map(pos, assoc);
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
