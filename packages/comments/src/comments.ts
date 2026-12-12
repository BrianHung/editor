import {
  addEffects,
  changedMapping,
  defineEffect,
  type Effect,
  effectsIn,
  hasEffect,
  isRemoteTransaction,
  type TransactionUpdate,
  transactionListeners,
} from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { isHistoryTransaction } from "prosemirror-history";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { Mappable, StepMap } from "prosemirror-transform";
import { Decoration, DecorationSet } from "prosemirror-view";

/** Where a comment is: a range of the document, by the id the app keeps its thread under. */
export interface CommentAnchor {
  id: string;
  from: number;
  to: number;
}

/** An anchor as the editor holds it now. */
export interface Comment extends CommentAnchor {
  /** Its text was deleted: the range has collapsed to the point where the text was. */
  orphaned: boolean;
}

/** What `commentsOf` returns. */
export interface CommentsState {
  /** Every comment, in the order they were added, orphaned ones included. */
  comments: readonly Comment[];
  /** The comment open for reading or replying, or null. */
  active: string | null;
}

interface PluginState extends CommentsState {
  decorations: DecorationSet;
  /** Where each comment's ends sat in text deleted under them, so undo can put them back. */
  lost: ReadonlyMap<string, Lost>;
}

/**
 * An edit a step made at an end of a comment: it replaced text the end was in or next to. `offset`
 * is where the end was in the text replaced, `deleted` that text, and `inserted` how much went in.
 */
interface Edit {
  offset: number;
  deleted: string;
  inserted: number;
}

/** The edits made at a comment's ends, each end's latest last, so undo can take them back. */
interface Lost {
  from: readonly Edit[];
  to: readonly Edit[];
}

/** At most this many edits are kept for each end, as prosemirror-history keeps 100 events. */
const MAX_EDITS = 100;

/** An anchor moved through a mapping as the plugin moves the ones it keeps: its text gone, it collapses where it was. */
const mapAnchor = (anchor: CommentAnchor, mapping: Mappable): CommentAnchor => ({
  ...anchor,
  from: mapping.map(anchor.from, 1),
  to: Math.max(mapping.map(anchor.from, 1), mapping.map(anchor.to, -1)),
});
/** Replace every anchor with these. */
const setEffect = defineEffect<readonly CommentAnchor[]>({ map: (anchors, mapping) => anchors.map((a) => mapAnchor(a, mapping)) });
/** Anchor a comment, or move one with the same id. */
const addEffect = defineEffect<CommentAnchor>({ map: mapAnchor });
/** Remove a comment's anchor, by id. */
const removeEffect = defineEffect<string>();
/** Make a comment active, or none (null). */
const activeEffect = defineEffect<string | null>();

const key = new PluginKey<PluginState>("comments");
const empty: CommentsState = { comments: [], active: null };

/** The comments and the active one. */
export function commentsOf(state: EditorState): CommentsState {
  const value = key.getState(state);
  return value ? { comments: value.comments, active: value.active } : empty;
}

/** The comments whose text covers `pos`, its ends included; orphaned ones have no text, so never. */
export const commentsAt = (state: EditorState, pos: number): Comment[] => commentsOf(state).comments.filter((c) => !c.orphaned && c.from <= pos && pos <= c.to);

const comment = ({ id, from, to }: CommentAnchor): Comment => ({ id, from, to, orphaned: from === to });

/** Throw a `RangeError` for an anchor outside `doc`, or one that ends before it starts. */
function checkAnchor(doc: Node, { from, to }: CommentAnchor) {
  if (from < 0 || to > doc.content.size || from > to) throw new RangeError(`Comment range ${from}-${to} is outside the document`);
}

const same = (a: readonly Comment[], b: readonly Comment[]) =>
  a.length === b.length &&
  a.every((c, i) => {
    const d = b[i];
    return !!d && c.id === d.id && c.from === d.from && c.to === d.to;
  });

/**
 * One inline decoration per stretch of text with the same comments on it, so overlapping comments
 * split into pieces that each list all of theirs.
 */
function decorate(doc: Node, comments: readonly Comment[], active: string | null): DecorationSet {
  const live = comments.filter((c) => !c.orphaned);
  if (live.length === 0) return DecorationSet.empty;
  const edges = [...new Set(live.flatMap((c) => [c.from, c.to]))].sort((a, b) => a - b);
  const decorations: Decoration[] = [];
  edges.forEach((from, i) => {
    const to = edges[i + 1];
    if (to === undefined) return;
    const ids = live.filter((c) => c.from <= from && to <= c.to).map((c) => c.id);
    if (ids.length === 0) return;
    const attrs: Record<string, string> = { "data-comment": "", "data-comment-ids": ids.join(" ") };
    if (active && ids.includes(active)) attrs["data-active"] = "";
    decorations.push(Decoration.inline(from, to, attrs));
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * Whether `tr` put text at an edge between two stretches inside a comment: text there is that
 * comment's, but a mapped decoration on either side leaves it out, so they are drawn again.
 */
function wroteAtInnerEdge(tr: Transaction, comments: readonly Comment[]): boolean {
  const live = comments.filter((c) => !c.orphaned);
  const mapping = changedMapping(tr);
  return live.some((c) =>
    [c.from, c.to].some((edge) => mapping.map(edge, -1) !== mapping.map(edge, 1) && live.some((other) => other.from < edge && edge < other.to)),
  );
}

/**
 * How many of `edits`, the latest, a step undoes, putting back `inserted` where it took out
 * `deleted` characters, and where in what it put back the end goes. One edit is undone by its
 * inverse: the very text it deleted put back. prosemirror-history merges adjacent steps, so one
 * step also undoes a run of deletions (backspacing) or of insertions (typing) at an end.
 */
function undone(edits: readonly Edit[], deleted: number, inserted: string): { count: number; offset: number } | null {
  let text = "";
  let offset = 0;
  let typed = 0;
  for (let count = 1; count <= edits.length; count++) {
    const edit = edits[edits.length - count];
    if (!edit) break;
    if (count > 1 && (edit.inserted ? edit.deleted || !typed : !edit.deleted || typed)) break;
    // Put back what each deleted, latest first, at the end as it then was.
    text = text.slice(0, offset) + edit.deleted + text.slice(offset);
    offset += edit.offset;
    typed += edit.inserted;
    if (text === inserted && typed === deleted) return { count, offset };
    if (text.length > inserted.length || typed > deleted) break;
  }
  return null;
}

/**
 * An end of a comment (`side` -1 for its start, 1 for its end) mapped through one step, from
 * `before` to `after`. A range the step replaced that the end is in or next to is an edit there,
 * added to `edits`; in undo and redo (`history`), one that undoes the latest edits takes them off
 * and puts the end back where it was in the text put back.
 */
function mapEnd(
  map: StepMap,
  [before, after]: [Node, Node],
  end: { pos: number; edits: readonly Edit[] },
  side: -1 | 1,
  history: boolean,
): { pos: number; edits: readonly Edit[]; back: boolean } {
  const { pos, edits } = end;
  let mapped: { pos: number; edits: readonly Edit[]; back: boolean } | null = null;
  map.forEach((oldStart, oldEnd, newStart, newEnd) => {
    if (mapped || pos < oldStart || pos > oldEnd) return;
    const deleted = before.textBetween(oldStart, oldEnd);
    const back = history ? undone(edits, deleted.length, after.textBetween(newStart, newEnd)) : null;
    if (back) mapped = { pos: newStart + back.offset, edits: edits.slice(0, -back.count), back: true };
    else {
      const edit = { offset: pos - oldStart, deleted, inserted: newEnd - newStart };
      mapped = { pos: map.map(pos, -side), edits: [...edits, edit].slice(-MAX_EDITS), back: false };
    }
  });
  return mapped ?? { pos: map.map(pos, -side), edits, back: false };
}

/**
 * Map each anchor through a change (`changedMapping`, so a binding that replaces the whole document,
 * as y-prosemirror does, moves it as an edit would), a step at a time: text typed at either edge
 * stays outside it. A comment whose text is deleted is orphaned at the point where the text was.
 * An undo or redo that puts back text deleted from under an end puts the end back (`mapEnd`), so a
 * comment comes back whole, orphaned or only cut short.
 */
function mapComments(tr: Transaction, comments: readonly Comment[], lost: ReadonlyMap<string, Lost>) {
  const history = isHistoryTransaction(tr);
  const { maps } = changedMapping(tr);
  const nextLost = new Map(lost);
  let changed = false;
  let restored = false;
  const next = comments.map((c) => {
    let from = { pos: c.from, edits: lost.get(c.id)?.from ?? [] };
    let to = { pos: c.to, edits: lost.get(c.id)?.to ?? [] };
    maps.forEach((map, i) => {
      const docs: [Node, Node] = [tr.docs[i] ?? tr.before, tr.docs[i + 1] ?? tr.doc];
      const start = mapEnd(map, docs, from, -1, history);
      const end = mapEnd(map, docs, to, 1, history);
      if (start.back || end.back) restored = true;
      // Text replaced under the whole comment leaves its start after its end: it collapses.
      [from, to] = [start, { ...end, pos: Math.max(start.pos, end.pos) }];
    });
    if (from.edits.length || to.edits.length) nextLost.set(c.id, { from: from.edits, to: to.edits });
    else nextLost.delete(c.id);
    if (from.pos === c.from && to.pos === c.to) return c;
    changed = true;
    return { id: c.id, from: from.pos, to: to.pos, orphaned: from.pos === to.pos };
  });
  return { comments: changed ? next : comments, lost: nextLost, restored };
}

/** `lost` less `id`'s cuts. */
const without = (lost: ReadonlyMap<string, Lost>, id: string): ReadonlyMap<string, Lost> =>
  lost.has(id) ? new Map([...lost].filter(([other]) => other !== id)) : lost;

/** Options for `defineComments`. */
export interface CommentsOptions {
  /**
   * Called with every anchor after this peer changes them: its own edit moving or orphaning one,
   * `addComment` or `removeComment`. Never for another peer's edit, which moves the anchors here
   * too but is that peer's to report, and never for `setComments`, which loads what the app has.
   */
  onChange?: (comments: readonly Comment[]) => void;
}

/**
 * Comment anchors in plugin state, mapped through every transaction. The commented text gets an
 * inline decoration with `data-comment`, its ids in `data-comment-ids`, and `data-active` on the
 * active comment's. Clicking commented text makes its comment active (the shortest, where comments
 * overlap); clicking other text clears it.
 */
export function commentsPlugin(): Plugin<PluginState> {
  return new Plugin<PluginState>({
    key,
    state: {
      init: () => ({ comments: [], active: null, decorations: DecorationSet.empty, lost: new Map() }),
      apply(tr, prev, _old, state) {
        const mapped = tr.docChanged ? mapComments(tr, prev.comments, prev.lost) : { comments: prev.comments, lost: prev.lost, restored: false };
        let { comments, lost } = mapped;
        let active = prev.active;
        // Every effect, in order: `sequence(addComment(a), addComment(b))` adds both.
        let told = false;
        for (const effect of effectsIn(tr)) {
          if (effect.is(setEffect)) {
            const held = comments;
            const loaded = effect.value.map(comment);
            if (!same(loaded, held)) comments = loaded;
            // An anchor loaded where it already was keeps its cuts; a moved or new one has none.
            const kept = (id: string) => {
              const [was, now] = [held, loaded].map((list) => list.find((c) => c.id === id));
              return !!was && !!now && was.from === now.from && was.to === now.to;
            };
            lost = new Map([...lost].filter(([id]) => kept(id)));
          } else if (effect.is(addEffect)) {
            const added = comment(effect.value);
            comments = comments.some((c) => c.id === added.id) ? comments.map((c) => (c.id === added.id ? added : c)) : [...comments, added];
            lost = without(lost, added.id);
          } else if (effect.is(removeEffect)) {
            const removed = effect.value;
            comments = comments.filter((c) => c.id !== removed);
            lost = without(lost, removed);
          } else if (effect.is(activeEffect)) {
            active = effect.value;
          } else continue;
          told = true;
        }
        if (active && !comments.some((c) => c.id === active)) active = null;
        if (comments === prev.comments && active === prev.active) {
          return tr.docChanged ? { ...prev, lost, decorations: prev.decorations.map(changedMapping(tr), tr.doc) } : prev;
        }
        // An edit only moves the decorations with the text, unless it put an orphaned comment back
        // or wrote where one comment's stretch meets another's inside a comment.
        const decorations =
          !told && tr.docChanged && !mapped.restored && !wroteAtInnerEdge(tr, prev.comments)
            ? prev.decorations.map(changedMapping(tr), tr.doc)
            : decorate(state.doc, comments, active);
        return { comments, active, decorations, lost };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
      handleClick(view, pos) {
        const under = commentsAt(view.state, pos);
        const shortest = under.reduce<Comment | null>((best, c) => (!best || c.to - c.from < best.to - best.from ? c : best), null);
        const id = shortest?.id ?? null;
        if (id !== commentsOf(view.state).active) setActiveComment(id)(view.state, view.dispatch);
        // The click still places the cursor.
        return false;
      },
    },
  });
}

/**
 * Whether a dispatch changed the anchors here, for this peer to report: `addComment`,
 * `removeComment`, or its own edit moving or orphaning one. Not `setComments`, which loads what the
 * app has, and not another peer's edit, which moves the anchors here as it does there but is theirs
 * to report. A gap, which can't say whose it was, is reported when the anchors changed.
 */
function changedHere({ transactions, startState, state }: TransactionUpdate): boolean {
  if (transactions.some((tr) => hasEffect(tr, setEffect))) return false;
  if (transactions.some((tr) => hasEffect(tr, addEffect) || hasEffect(tr, removeEffect))) return true;
  const [root] = transactions;
  return key.getState(state)?.comments !== key.getState(startState)?.comments && !(root && isRemoteTransaction(root, state));
}

/** `onChange`, told of each dispatch that changed the anchors here. */
export const commentsListener = ({ onChange }: CommentsOptions = {}) =>
  transactionListeners.of((update) => {
    if (onChange && changedHere(update)) onChange(commentsOf(update.state).comments);
  });

const run = <T>(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined, effect: Effect<T>) => {
  if (!key.getState(state)) return false;
  dispatch?.(addEffects(state.tr, effect).setMeta("addToHistory", false));
  return true;
};

/**
 * Anchor a comment to `range`, the selection by default. An id already used moves to the new range.
 * Fails on an empty range; throws a `RangeError` for one outside the document or backwards.
 */
export const addComment =
  (id: string, range?: { from: number; to: number }): Command =>
  (state, dispatch) => {
    const { from, to } = range ?? state.selection;
    checkAnchor(state.doc, { id, from, to });
    if (from === to) return false;
    return run(state, dispatch, addEffect.of({ id, from, to }));
  };

/** Remove a comment's anchor. */
export const removeComment =
  (id: string): Command =>
  (state, dispatch) =>
    commentsOf(state).comments.some((c) => c.id === id) && run(state, dispatch, removeEffect.of(id));

/**
 * Replace every anchor with the app's, as its storage has them now. `onChange` isn't called for
 * these. Anchors equal to the ones held keep them, so loading after every change costs nothing.
 * Throws a `RangeError` for an anchor outside the document.
 */
export const setComments =
  (anchors: readonly CommentAnchor[]): Command =>
  (state, dispatch) => {
    for (const anchor of anchors) checkAnchor(state.doc, anchor);
    return run(state, dispatch, setEffect.of(anchors));
  };

/** Make a comment active (its text gets `data-active`), or none with null. */
export const setActiveComment =
  (id: string | null): Command =>
  (state, dispatch) =>
    (id === null || commentsOf(state).comments.some((c) => c.id === id)) && run(state, dispatch, activeEffect.of(id));
