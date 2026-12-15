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
import type { Node, Slice } from "prosemirror-model";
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
  /** Content deleted from under each comment's ends, so undo can put the ends back with it. */
  cuts: ReadonlyMap<string, Cuts>;
  /** The anchors at each document this peer's edits went through, for undo and redo to put back. */
  journal: Journal;
}

/**
 * The documents this peer's own edits went through, oldest first, and where each comment was in
 * each; `at` is the current one. An undo or redo that brings back one of these documents brings
 * back its anchors, exactly: putting back what was cut, which mapping alone can't, is only a guess
 * when equal content is put back in more than one place. Another peer's edit, or one kept out of
 * the history, leaves documents the history can't return to, and clears it: `cuts` then answer.
 */
interface Journal {
  docs: readonly { doc: Node; anchors: ReadonlyMap<string, CommentAnchor> }[];
  at: number;
}

const emptyJournal: Journal = { docs: [], at: -1 };

const anchorsOf = (comments: readonly Comment[]) => new Map(comments.map((c) => [c.id, c] as const));

/** The journal after `tr`, which took the anchors from `before` to `after`. */
function record(journal: Journal, tr: Transaction, state: EditorState, before: readonly Comment[], after: readonly Comment[]): Journal {
  if (!tr.docChanged || isHistoryTransaction(tr)) return journal;
  if (tr.getMeta("addToHistory") === false || isRemoteTransaction(tr, state)) return emptyJournal;
  let docs = journal.docs.slice(0, journal.at + 1);
  if (docs.at(-1)?.doc !== tr.before) docs = [{ doc: tr.before, anchors: anchorsOf(before) }];
  docs = [...docs, { doc: tr.doc, anchors: anchorsOf(after) }].slice(-(MAX_CUTS + 1));
  return { docs, at: docs.length - 1 };
}

/** The document `tr` (an undo or redo) brought back, nearest the current one, and its anchors put back on the comments. */
function recall(journal: Journal, tr: Transaction, comments: readonly Comment[]): { journal: Journal; comments: readonly Comment[] } | null {
  const { docs, at } = journal;
  if (docs[at]?.doc !== tr.before) return null;
  let found = -1;
  for (let i = at - 1; i >= 0 && found < 0; i--) if (docs[i]?.doc.eq(tr.doc)) found = i;
  for (let i = at + 1; i < docs.length && found < 0; i++) if (docs[i]?.doc.eq(tr.doc)) found = i;
  const entry = docs[found];
  if (!entry) return null;
  const back = comments.map((c) => {
    const was = entry.anchors.get(c.id);
    return was && (was.from !== c.from || was.to !== c.to) ? comment(was) : c;
  });
  return { journal: { docs: docs.map((d, i) => (i === found ? { ...d, doc: tr.doc } : d)), at: found }, comments: back };
}

/** The journal without `id`'s anchors, for a comment added, moved or removed: undo doesn't take that back. */
const forget = (journal: Journal, id: string): Journal => ({
  ...journal,
  docs: journal.docs.map((d) => (d.anchors.has(id) ? { ...d, anchors: new Map([...d.anchors].filter(([other]) => other !== id)) } : d)),
});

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
interface Cuts {
  from: readonly Cut[];
  to: readonly Cut[];
}

/** At most this many cuts are kept for each end, as prosemirror-history keeps 100 events. */
const MAX_CUTS = 100;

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
function mapComments(tr: Transaction, comments: readonly Comment[], cuts: ReadonlyMap<string, Cuts>) {
  const history = isHistoryTransaction(tr);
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

/** `cuts` less `id`'s. */
const without = (cuts: ReadonlyMap<string, Cuts>, id: string): ReadonlyMap<string, Cuts> =>
  cuts.has(id) ? new Map([...cuts].filter(([other]) => other !== id)) : cuts;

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
      init: () => ({ comments: [], active: null, decorations: DecorationSet.empty, cuts: new Map(), journal: emptyJournal }),
      apply(tr, prev, _old, state) {
        const mapped = tr.docChanged ? mapComments(tr, prev.comments, prev.cuts) : { comments: prev.comments, cuts: prev.cuts, restored: false };
        let { comments, cuts, restored } = mapped;
        let journal = prev.journal;
        const recalled = tr.docChanged && isHistoryTransaction(tr) ? recall(journal, tr, comments) : null;
        if (recalled) {
          journal = recalled.journal;
          if (recalled.comments.some((c, i) => c !== comments[i])) {
            comments = recalled.comments;
            restored = true;
          }
        } else journal = record(journal, tr, state, prev.comments, comments);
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
            cuts = new Map([...cuts].filter(([id]) => kept(id)));
            journal = emptyJournal;
          } else if (effect.is(addEffect)) {
            const added = comment(effect.value);
            comments = comments.some((c) => c.id === added.id) ? comments.map((c) => (c.id === added.id ? added : c)) : [...comments, added];
            cuts = without(cuts, added.id);
            journal = forget(journal, added.id);
          } else if (effect.is(removeEffect)) {
            const removed = effect.value;
            comments = comments.filter((c) => c.id !== removed);
            cuts = without(cuts, removed);
            journal = forget(journal, removed);
          } else if (effect.is(activeEffect)) {
            active = effect.value;
          } else continue;
          told = true;
        }
        if (active && !comments.some((c) => c.id === active)) active = null;
        if (comments === prev.comments && active === prev.active) {
          return tr.docChanged
            ? { ...prev, cuts, journal, decorations: prev.decorations.map(changedMapping(tr), tr.doc) }
            : journal === prev.journal
              ? prev
              : { ...prev, journal };
        }
        // An edit only moves the decorations with the text, unless it put an orphaned comment back
        // or wrote where one comment's stretch meets another's inside a comment.
        const decorations =
          !told && tr.docChanged && !restored && !wroteAtInnerEdge(tr, prev.comments)
            ? prev.decorations.map(changedMapping(tr), tr.doc)
            : decorate(state.doc, comments, active);
        return { comments, active, decorations, cuts, journal };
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
