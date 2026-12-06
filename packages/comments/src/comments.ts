import type { Node } from "prosemirror-model";
import { isHistoryTransaction } from "prosemirror-history";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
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

interface CommentsState {
  comments: readonly Comment[];
  active: string | null;
  decorations: DecorationSet;
  /** The list `setComments` loaded, so it isn't reported back to the app. */
  loaded: readonly Comment[] | null;
  /** Where each orphaned comment sat in the text that went, so undo can put it back. */
  lost: ReadonlyMap<string, Lost>;
}

/** An orphaned comment's place in the deleted text: its offset from where that text started, and its length. */
interface Lost {
  offset: number;
  length: number;
}

type Meta = { set: readonly CommentAnchor[] } | { add: CommentAnchor } | { remove: string } | { active: string | null };

const key = new PluginKey<CommentsState>("comments");

/** The comments, in the order they were added, orphaned ones included. */
export const commentsOf = (state: EditorState): readonly Comment[] => key.getState(state)?.comments ?? [];

/** The comment open for reading or replying, if any. */
export const activeComment = (state: EditorState): string | null => key.getState(state)?.active ?? null;

/** The comments whose text covers `pos`, its ends included; orphaned ones have no text, so never. */
export const commentsAt = (state: EditorState, pos: number): Comment[] => commentsOf(state).filter((c) => !c.orphaned && c.from <= pos && pos <= c.to);

const comment = (doc: Node, { id, from, to }: CommentAnchor): Comment => {
  const size = doc.content.size;
  const a = Math.max(0, Math.min(from, size));
  const b = Math.max(a, Math.min(to, size));
  return { id, from: a, to: b, orphaned: a === b };
};

/**
 * One inline decoration per stretch of text with the same comments on it, so overlapping comments
 * split into pieces that each list all of theirs.
 */
function decorate(doc: Node, comments: readonly Comment[], active: string | null): DecorationSet {
  const live = comments.filter((c) => !c.orphaned);
  if (live.length === 0) return DecorationSet.empty;
  const edges = [...new Set(live.flatMap((c) => [c.from, c.to]))].sort((a, b) => a - b);
  const decorations: Decoration[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const from = edges[i]!;
    const to = edges[i + 1]!;
    const ids = live.filter((c) => c.from <= from && to <= c.to).map((c) => c.id);
    if (ids.length === 0) continue;
    const attrs: Record<string, string> = { "data-comment": "", "data-comment-ids": ids.join(" ") };
    if (active && ids.includes(active)) attrs["data-active"] = "";
    decorations.push(Decoration.inline(from, to, attrs));
  }
  return DecorationSet.create(doc, decorations);
}

/**
 * Map each anchor through a change: text typed at either edge stays outside it. A comment whose
 * text is deleted is orphaned at the point where the text was, and remembers its place in it; an
 * undo or redo that puts that text back puts the comment back on it.
 */
function mapComments(tr: Transaction, comments: readonly Comment[], lost: ReadonlyMap<string, Lost>) {
  const history = isHistoryTransaction(tr);
  const inverse = tr.mapping.invert();
  const nextLost = new Map(lost);
  let changed = false;
  const next = comments.map((c) => {
    let from = tr.mapping.map(c.from, 1);
    let to = Math.max(from, tr.mapping.map(c.to, -1));
    const place = lost.get(c.id);
    if (c.orphaned && place && history) {
      const start = tr.mapping.map(c.from, -1);
      if (tr.mapping.map(c.from, 1) - start >= place.offset + place.length) {
        from = start + place.offset;
        to = from + place.length;
      }
    }
    const orphaned = from === to;
    if (orphaned && !c.orphaned) nextLost.set(c.id, { offset: c.from - inverse.map(from, -1), length: c.to - c.from });
    if (!orphaned) nextLost.delete(c.id);
    if (from === c.from && to === c.to) return c;
    changed = true;
    return { id: c.id, from, to, orphaned };
  });
  return { comments: changed ? next : comments, lost: nextLost };
}

/** Options for `defineComments`. */
export interface CommentsOptions {
  /**
   * Called after a change moves, adds or removes an anchor, with all of them, so the app can store
   * them. Not called for `setComments`, which loads what the app already has.
   */
  onChange?: (comments: readonly Comment[]) => void;
}

/**
 * Comment anchors in plugin state, mapped through every transaction. The commented text gets an
 * inline decoration with `data-comment`, its ids in `data-comment-ids`, and `data-active` on the
 * active comment's. Clicking commented text makes its comment active (the shortest, where comments
 * overlap); clicking other text clears it.
 */
export function commentsPlugin({ onChange }: CommentsOptions = {}): Plugin<CommentsState> {
  return new Plugin<CommentsState>({
    key,
    state: {
      init: () => ({ comments: [], active: null, decorations: DecorationSet.empty, loaded: null, lost: new Map() }),
      apply(tr, prev, _old, state) {
        const meta = tr.getMeta(key) as Meta | undefined;
        const mapped = tr.docChanged ? mapComments(tr, prev.comments, prev.lost) : { comments: prev.comments, lost: prev.lost };
        let comments = mapped.comments;
        let lost = mapped.lost;
        let active = prev.active;
        let loaded = prev.loaded;
        if (meta && "set" in meta) {
          loaded = comments = meta.set.map((a) => comment(state.doc, a));
          lost = new Map();
        } else if (meta && "add" in meta) {
          const added = comment(state.doc, meta.add);
          comments = comments.some((c) => c.id === added.id) ? comments.map((c) => (c.id === added.id ? added : c)) : [...comments, added];
        } else if (meta && "remove" in meta) comments = comments.filter((c) => c.id !== meta.remove);
        else if (meta && "active" in meta) active = meta.active;
        if (active && !comments.some((c) => c.id === active)) active = null;
        if (comments === prev.comments && active === prev.active) {
          return tr.docChanged ? { ...prev, lost, decorations: prev.decorations.map(tr.mapping, tr.doc) } : prev;
        }
        return { comments, active, decorations: decorate(state.doc, comments, active), loaded, lost };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
      handleClick(view, pos) {
        const under = commentsAt(view.state, pos);
        const shortest = under.reduce<Comment | null>((best, c) => (!best || c.to - c.from < best.to - best.from ? c : best), null);
        const id = shortest?.id ?? null;
        if (id !== activeComment(view.state)) setActiveComment(id)(view.state, view.dispatch);
        // The click still places the cursor.
        return false;
      },
    },
    view: () => ({
      update(view, prevState) {
        const before = key.getState(prevState);
        const after = key.getState(view.state);
        // Unchanged, or just loaded by the app, which already has them.
        if (!onChange || !before || !after || before.comments === after.comments || after.comments === after.loaded) return;
        onChange(after.comments);
      },
    }),
  });
}

const run = (state: EditorState, dispatch: ((tr: Transaction) => void) | undefined, meta: Meta) => {
  if (!key.getState(state)) return false;
  dispatch?.(state.tr.setMeta(key, meta).setMeta("addToHistory", false));
  return true;
};

/** Anchor a comment to `from`–`to`, the selection by default. An id already used moves to the new range. Fails on an empty range. */
export const addComment =
  (id: string, from?: number, to?: number): Command =>
  (state, dispatch) => {
    const a = from ?? state.selection.from;
    const b = to ?? (from === undefined ? state.selection.to : a);
    if (a >= b) return false;
    return run(state, dispatch, { add: { id, from: a, to: b } });
  };

/** Remove a comment's anchor. */
export const removeComment =
  (id: string): Command =>
  (state, dispatch) =>
    commentsOf(state).some((c) => c.id === id) && run(state, dispatch, { remove: id });

/** Replace every anchor with the app's, as loaded from its storage. `onChange` isn't called for these. */
export const setComments =
  (anchors: readonly CommentAnchor[]): Command =>
  (state, dispatch) =>
    run(state, dispatch, { set: anchors });

/** Make a comment active (its text gets `data-active`), or none with null. */
export const setActiveComment =
  (id: string | null): Command =>
  (state, dispatch) =>
    (id === null || commentsOf(state).some((c) => c.id === id)) && run(state, dispatch, { active: id });
