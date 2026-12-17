import { changedMapping, positionFinderOf } from "@editor-components/core/internal";
import type { Node, Slice } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { StepMap } from "prosemirror-transform";
import { type CommentRange, comment, item } from "./anchor";

/**
 * Content a step deleted from under an end of a comment: `slice`, deleted at `at` (mapped on as the
 * document changes, before anything inserted there), with the end `offset` into it. An undo that
 * puts the same content back at `at` puts the end back too. Cuts made where this content was,
 * deleted with it, are `inner`, their `at` counted from its start; content deleted only over
 * earlier cuts, not under the end, is a cut with a null `offset` that carries them.
 */
interface Cut {
  at: number;
  slice: Slice;
  offset: number | null;
  inner: readonly Cut[];
}

/** The cuts at each end of a comment, the latest last. */
export interface Cuts {
  from: readonly Cut[];
  to: readonly Cut[];
}

/** At most this many cuts are kept for each end, as prosemirror-history keeps 100 events. */
export const MAX_CUTS = 100;

/** An end of a comment and the cuts made at it. */
interface End {
  pos: number;
  cuts: readonly Cut[];
}

/**
 * An end of a comment (`side` -1 for its start, 1 for its end) mapped through one step, from
 * `before` to `after`.
 *
 * Content the step deletes on the comment's side of the end is a cut. In undo and redo
 * (`history`), a step that puts a cut's content back where it was, the same content at the same
 * place, puts the end back where it was in it, and the cuts inside it come back out; prosemirror-
 * history merges the steps of one event, so a step can put back several cuts at once, typing
 * replaced. Anything else maps the end as any edit does.
 */
function mapEnd(map: StepMap, [before, after]: [Node, Node], end: End, side: -1 | 1, history: boolean): End & { back: boolean } {
  let pos: number | null = null;
  // Cuts still in `before`'s positions, and those put back, in `after`'s.
  const waiting = [...end.cuts];
  const out: Cut[] = [];
  if (history) {
    map.forEach((oldStart, oldEnd, newStart, newEnd) => {
      const fits = (cut: Cut, x: number) => x + cut.slice.size <= newEnd && after.slice(x, x + cut.slice.size).eq(cut.slice);
      const putBack = (cut: Cut, x: number) => {
        if (cut.offset !== null) pos = x + cut.offset;
        for (const inner of [...cut.inner].reverse()) {
          if (fits(inner, x + inner.at)) putBack(inner, x + inner.at);
          else out.unshift({ ...inner, at: x + inner.at });
        }
      };
      for (let i = waiting.length - 1; i >= 0; i--) {
        const cut = waiting[i];
        if (!cut || cut.at < oldStart || cut.at > oldEnd || !fits(cut, newStart + cut.at - oldStart)) continue;
        waiting.splice(i, 1);
        putBack(cut, newStart + cut.at - oldStart);
      }
    });
  }
  const made: Cut[] = [];
  map.forEach((oldStart, oldEnd, newStart) => {
    if (oldEnd === oldStart) return;
    // Content deleted on the comment's side of the end, which an undo must put back inside it.
    const under = pos === null && oldStart <= end.pos && end.pos <= oldEnd && (side < 0 ? end.pos < oldEnd : end.pos > oldStart);
    // Earlier cuts where the content was go with it; one at its start stays before it.
    const inner: Cut[] = [];
    for (let i = waiting.length - 1; i >= 0; i--) {
      const each = waiting[i];
      if (!each || each.at <= oldStart || each.at > oldEnd) continue;
      waiting.splice(i, 1);
      inner.unshift({ ...each, at: each.at - oldStart });
    }
    if (under || inner.length) made.push({ at: newStart, slice: before.slice(oldStart, oldEnd), offset: under ? end.pos - oldStart : null, inner });
  });
  const cuts = [...waiting.map((each) => ({ ...each, at: map.map(each.at, -1) })), ...out, ...made].slice(-MAX_CUTS);
  return { pos: pos ?? map.map(end.pos, -side), cuts, back: pos !== null };
}

/**
 * Map each anchor through a change (`changedMapping`, so a binding that replaces the whole document,
 * as y-prosemirror does, moves it as an edit would), a step at a time: text typed at either edge
 * stays outside it. A comment whose text is deleted is orphaned at the point where the text was.
 * An undo or redo that puts back text deleted from under an end puts the end back (`mapEnd`), so a
 * comment comes back whole, orphaned or only cut short.
 */
export function mapComments(tr: Transaction, history: boolean, comments: readonly CommentRange[], cuts: ReadonlyMap<string, Cuts>) {
  const { maps } = changedMapping(tr);
  const nextCuts = new Map(cuts);
  let changed = false;
  let restored = false;
  const next = comments.map((c) => {
    let from: End = { pos: c.from, cuts: cuts.get(c.id)?.from ?? [] };
    let to: End = { pos: c.to, cuts: cuts.get(c.id)?.to ?? [] };
    maps.forEach((map, i) => {
      const docs: [Node, Node] = [tr.docs[i] ?? tr.before, tr.docs[i + 1] ?? tr.doc];
      const start = mapEnd(map, docs, from, -1, history);
      const end = mapEnd(map, docs, to, 1, history);
      if (start.back || end.back) restored = true;
      // Text replaced under the whole comment leaves its start after its end: it collapses.
      [from, to] = [start, { ...end, pos: Math.max(start.pos, end.pos) }];
    });
    if (from.cuts.length || to.cuts.length) nextCuts.set(c.id, { from: from.cuts, to: to.cuts });
    else nextCuts.delete(c.id);
    if (from.pos === c.from && to.pos === c.to) return c;
    changed = true;
    return { id: c.id, from: from.pos, to: to.pos, orphaned: from.pos === to.pos };
  });
  return { comments: changed ? next : comments, cuts: nextCuts, restored };
}

/**
 * The anchors after a binding's change (another peer's, or its own undo) where the binding found
 * their ends (`positionFinders`), rather than where `changedMapping` mapped them: as the change was
 * written, not as a diff reads it.
 */
export function foundAgain(tr: Transaction, state: EditorState, before: readonly CommentRange[], mapped: readonly CommentRange[]): readonly CommentRange[] {
  const find = positionFinderOf(tr, state);
  if (!find) return mapped;
  let changed = false;
  const next = mapped.map((c, i) => {
    const was = item(before, i);
    const from = find(was.from, 1);
    const to = find(was.to, -1);
    if (from === null || to === null || (from === c.from && Math.max(from, to) === c.to)) return c;
    changed = true;
    return comment({ id: c.id, from, to: Math.max(from, to) });
  });
  return changed ? next : mapped;
}

/** `cuts` less `id`'s. */
export const without = (cuts: ReadonlyMap<string, Cuts>, id: string): ReadonlyMap<string, Cuts> =>
  cuts.has(id) ? new Map([...cuts].filter(([other]) => other !== id)) : cuts;
