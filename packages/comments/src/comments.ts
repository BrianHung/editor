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
import type { Mappable } from "prosemirror-transform";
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
  /** Where each orphaned comment sat in the text that went, so undo can put it back. */
  lost: ReadonlyMap<string, Lost>;
}

/** An orphaned comment's place in the deleted text: its offset from where that text started, and its length. */
interface Lost {
  offset: number;
  length: number;
}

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
 * Map each anchor through a change (`changedMapping`, so a binding that replaces the whole document,
 * as y-prosemirror does, moves it as an edit would): text typed at either edge stays outside it. A comment whose
 * text is deleted is orphaned at the point where the text was, and remembers its place in it; an
 * undo or redo that puts that text back puts the comment back on it (`restored`).
 */
function mapComments(tr: Transaction, comments: readonly Comment[], lost: ReadonlyMap<string, Lost>) {
  const history = isHistoryTransaction(tr);
  const mapping = changedMapping(tr);
  const inverse = mapping.invert();
  const nextLost = new Map(lost);
  let changed = false;
  let restored = false;
  const next = comments.map((c) => {
    let from = mapping.map(c.from, 1);
    let to = Math.max(from, mapping.map(c.to, -1));
    const place = lost.get(c.id);
    if (c.orphaned && place && history) {
      const start = mapping.map(c.from, -1);
      if (mapping.map(c.from, 1) - start >= place.offset + place.length) {
        from = start + place.offset;
        to = from + place.length;
      }
    }
    const orphaned = from === to;
    if (orphaned && !c.orphaned) nextLost.set(c.id, { offset: c.from - inverse.map(from, -1), length: c.to - c.from });
    if (!orphaned) nextLost.delete(c.id);
    if (c.orphaned && !orphaned) restored = true;
    if (from === c.from && to === c.to) return c;
    changed = true;
    return { id: c.id, from, to, orphaned };
  });
  return { comments: changed ? next : comments, lost: nextLost, restored };
}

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
            const loaded = effect.value.map(comment);
            if (!same(loaded, comments)) comments = loaded;
            const now = comments;
            lost = new Map([...lost].filter(([id]) => now.some((c) => c.id === id && c.orphaned)));
          } else if (effect.is(addEffect)) {
            const added = comment(effect.value);
            comments = comments.some((c) => c.id === added.id) ? comments.map((c) => (c.id === added.id ? added : c)) : [...comments, added];
          } else if (effect.is(removeEffect)) {
            const removed = effect.value;
            comments = comments.filter((c) => c.id !== removed);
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
