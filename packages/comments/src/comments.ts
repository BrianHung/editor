import {
  addEffects,
  defineEffect,
  effectValues,
  isRemoteTransaction,
  type StateEffect,
  transactionListeners,
  type TransactionUpdate,
} from "@editor-components/core";
import { changedMapping, effectsIn, isUndoRedo, type KeptPosition, skipHistory } from "@editor-components/core/internal";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { anchorsOf, type CommentAnchor, type CommentRange, checkAnchor, comment, mapAnchor } from "./anchor";
import { emptyJournal, forget, type Journal, recall, record } from "./journal";
import { type Cuts, foundAgain, mapComments, without } from "./mapping";

/** What `commentsOf` returns. */
export interface CommentsState {
  /** Every comment, in the order they were added, orphaned ones included. */
  comments: readonly CommentRange[];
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
export const commentsAt = (state: EditorState, pos: number): readonly CommentRange[] =>
  commentsOf(state).comments.filter((c) => !c.orphaned && c.from <= pos && pos <= c.to);

const same = (a: readonly CommentRange[], b: readonly CommentRange[]) =>
  a.length === b.length &&
  a.every((c, i) => {
    const d = b[i];
    return !!d && c.id === d.id && c.from === d.from && c.to === d.to;
  });

/**
 * One inline decoration per stretch of text with the same comments on it, so overlapping comments
 * split into pieces that each list all of theirs.
 */
function decorate(doc: Node, comments: readonly CommentRange[], active: string | null): DecorationSet {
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
function wroteAtInnerEdge(tr: Transaction, comments: readonly CommentRange[]): boolean {
  const live = comments.filter((c) => !c.orphaned);
  const mapping = changedMapping(tr);
  return live.some((c) =>
    [c.from, c.to].some((edge) => mapping.map(edge, -1) !== mapping.map(edge, 1) && live.some((other) => other.from < edge && edge < other.to)),
  );
}

/** Each comment's ends, for a binding to find exactly after another peer's change. */
export const keptEnds = (state: EditorState): KeptPosition[] =>
  (key.getState(state)?.comments ?? []).flatMap((c) => [
    { pos: c.from, assoc: 1 as const },
    { pos: c.to, assoc: -1 as const },
  ]);

/** Options for `defineComments`. */
export interface CommentsOptions {
  /**
   * Called with every anchor after this peer changes them: its own edit moving or orphaning one,
   * `addComment` or `removeComment`. Never for another peer's edit, which moves the anchors here
   * too but is that peer's to report, and never for `setComments`, which loads what the app has.
   */
  onChange?: ((comments: readonly CommentRange[]) => void) | undefined;
}

/** What `tr`'s effects make of the comments, in order: `sequence(addComment(a), addComment(b))` adds both. `told` says whether any did. */
function applyCommentEffects(tr: Transaction, held: Pick<PluginState, "comments" | "cuts" | "journal" | "active">) {
  let { comments, cuts, journal, active } = held;
  let told = false;
  for (const effect of effectsIn(tr)) {
    if (effect.is(setEffect)) {
      const loaded = effect.value.map(comment);
      // Compared by id: an app storing the anchors on every change can load them back in another order.
      const [was, now] = [anchorsOf(comments), anchorsOf(loaded)];
      const moved = [...new Set([...was.keys(), ...now.keys()])].filter((id) => {
        const [a, b] = [was.get(id), now.get(id)];
        return !a || !b || a.from !== b.from || a.to !== b.to;
      });
      if (!moved.length && same(loaded, comments)) continue;
      comments = loaded;
      // An anchor loaded where it already was keeps its cuts, and undo keeps what it knows of it; a
      // moved, new or removed one has neither.
      cuts = new Map([...cuts].filter(([id]) => !moved.includes(id)));
      for (const id of moved) journal = forget(journal, id);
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
  return { comments, cuts, journal, active, told };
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
        const history = isUndoRedo(tr, state);
        const mapped = tr.docChanged ? mapComments(tr, history, prev.comments, prev.cuts) : { comments: prev.comments, cuts: prev.cuts, restored: false };
        let { comments, cuts, restored } = mapped;
        // A binding's change, another peer's or its own undo: it found the ends again where it can.
        if (tr.docChanged) {
          // Found again elsewhere, or orphaned: the mapped highlight is no longer where the anchor is.
          const again = foundAgain(tr, state, prev.comments, comments);
          if (again !== comments) restored = true;
          comments = again;
        }
        let journal = prev.journal;
        const recalled = tr.docChanged && history ? recall(journal, tr, prev.comments, comments) : null;
        if (recalled) {
          journal = recalled.journal;
          if (recalled.comments.some((c, i) => c !== comments[i])) {
            comments = recalled.comments;
            restored = true;
          }
        } else journal = record(journal, tr, state, prev.comments, comments);
        const effects = applyCommentEffects(tr, { comments, cuts, journal, active: prev.active });
        ({ comments, cuts, journal } = effects);
        const { told } = effects;
        const active = effects.active && comments.some((c) => c.id === effects.active) ? effects.active : null;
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
        const shortest = under.reduce<CommentRange | null>((best, c) => (!best || c.to - c.from < best.to - best.from ? c : best), null);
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
  if (transactions.some((tr) => effectValues(tr, setEffect).length > 0)) return false;
  if (transactions.some((tr) => effectValues(tr, addEffect).length > 0 || effectValues(tr, removeEffect).length > 0)) return true;
  const [root] = transactions;
  return key.getState(state)?.comments !== key.getState(startState)?.comments && !(root && isRemoteTransaction(root, state));
}

/** `onChange`, told of each dispatch that changed the anchors here. */
export const commentsListener = ({ onChange }: CommentsOptions = {}) =>
  transactionListeners.of((update) => {
    if (onChange && changedHere(update)) onChange(commentsOf(update.state).comments);
  });

const run = <T>(state: EditorState, dispatch: ((tr: Transaction) => void) | undefined, effect: StateEffect<T>) => {
  if (!key.getState(state)) return false;
  dispatch?.(skipHistory(addEffects(state.tr, effect)));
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
