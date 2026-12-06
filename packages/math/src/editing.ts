import type { Node as PMNode } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, type Selection, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

/**
 * Which equation is open for editing, and its source as typed so far. The draft lives here, not in
 * the document, so the equation previews as you type and the edit lands as one undoable change.
 */
export interface MathEditing {
  /** The equation's position. */
  pos: number;
  /** The source being typed. */
  draft: string;
  /** It was just made (by `$$` or a command): cancelling an empty one removes it. */
  isNew: boolean;
}

type Meta = { open: Editing } | { draft: string } | { close: true };

/** The open equation, with the time a new one went in, so its first source joins that undo step. */
type Editing = MathEditing & { since?: number };

const key = new PluginKey<Editing | null>("math-editing");

const isMathNode = (node: PMNode | null | undefined): node is PMNode => node?.type.name === "math_inline" || node?.type.name === "math_block";

/** The equation open for editing, if any. */
export const mathEditing = (state: EditorState): MathEditing | null => {
  const editing = key.getState(state);
  if (!editing) return null;
  let open = shown.get(editing);
  if (!open) shown.set(editing, (open = { pos: editing.pos, draft: editing.draft, isNew: editing.isNew }));
  return open;
};
const shown = new WeakMap<Editing, MathEditing>();

/**
 * The attributes the open equation's node decoration carries: `data-editing`, and `data-math-draft`
 * with the source as typed. A node view gets them as props (react-prosemirror merges a node
 * decoration's attributes into the view's props), so it previews the draft without reading state.
 */
export const MATH_DRAFT_ATTR = "data-math-draft";

/**
 * Tracks the open equation and marks it with a node decoration; opens an equation when it is
 * clicked, or when the cursor arrows onto an inline one.
 */
export const mathEditingPlugin = () =>
  new Plugin<Editing | null>({
    key,
    props: {
      // Only an editor that can be edited opens an equation; a read-only one just shows it. The
      // equation is the one the browser hit, found from the event's target: ProseMirror's
      // `handleClickOn` goes by the click's coordinates, which a mouse event rounds to whole
      // pixels, and KaTeX's glyphs (and its 1px MathML) reach past the equation's own box, so a
      // click on its edge can resolve to the text around it.
      handleClick(view, _pos, event) {
        if (!view.editable || !(event.target instanceof Node)) return false;
        const pos = view.posAtDOM(event.target, 0);
        const node = view.state.doc.nodeAt(pos);
        if (!isMathNode(node) || !view.nodeDOM(pos)?.contains(event.target)) return false;
        return openMath(pos)(view.state, view.dispatch);
      },
      handleKeyDown(view, event) {
        if (!view.editable) return false;
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return false;
        if (event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return false;
        const { selection } = view.state;
        if (!(selection instanceof TextSelection) || !selection.empty) return false;
        // Arrowing onto an equation opens it, as typing into it would.
        const $cursor = selection.$from;
        const left = event.key === "ArrowLeft";
        const node = left ? $cursor.nodeBefore : $cursor.nodeAfter;
        if (node?.type.name !== "math_inline") return false;
        return openMath(left ? $cursor.pos - node.nodeSize : $cursor.pos)(view.state, view.dispatch);
      },
      decorations(state) {
        const editing = key.getState(state);
        const node = editing && state.doc.nodeAt(editing.pos);
        if (!editing || !node) return null;
        return DecorationSet.create(state.doc, [
          Decoration.node(editing.pos, editing.pos + node.nodeSize, { "data-editing": "", [MATH_DRAFT_ATTR]: editing.draft }),
        ]);
      },
    },
    state: {
      init: () => null,
      apply(tr, editing, _old, state) {
        const meta = tr.getMeta(key) as Meta | undefined;
        if (meta && "open" in meta) return meta.open;
        if (meta && "close" in meta) return null;
        if (!editing) return null;
        const pos = tr.mapping.mapResult(editing.pos);
        // The equation went (deleted, or replaced by an edit elsewhere): stop editing it.
        if (pos.deleted || !isMathNode(state.doc.nodeAt(pos.pos))) return null;
        // An equation is open only while it is the selected node: a click or a key that moves the
        // selection elsewhere (another equation, the text) closes it.
        const { selection } = state;
        if (!(selection instanceof NodeSelection && selection.from === pos.pos)) return null;
        const draft = meta && "draft" in meta ? meta.draft : editing.draft;
        return pos.pos === editing.pos && draft === editing.draft ? editing : { ...editing, pos: pos.pos, draft };
      },
    },
  });

const withMeta = (tr: Transaction, meta: Meta) => tr.setMeta(key, meta);

/** Select the equation at `pos` in `tr`'s document and open it for editing, with its source as the draft. */
export function openMathIn(tr: Transaction, pos: number, isNew = false): Transaction {
  const node = tr.doc.nodeAt(pos);
  if (!isMathNode(node)) throw new RangeError(`No equation at ${pos}.`);
  return withMeta(tr.setSelection(NodeSelection.create(tr.doc, pos)), { open: { pos, draft: node.attrs.latex, isNew, ...(isNew ? { since: tr.time } : {}) } });
}

/** Open the equation at `pos` for editing, with its source as the draft. */
export const openMath =
  (pos: number): Command =>
  (state, dispatch) => {
    if (!isMathNode(state.doc.nodeAt(pos))) return false;
    dispatch?.(openMathIn(state.tr, pos).scrollIntoView());
    return true;
  };

/** Open the selected equation (Enter on a selected one). */
export const openSelectedMath = (): Command => (state, dispatch) =>
  state.selection instanceof NodeSelection ? openMath(state.selection.from)(state, dispatch) : false;

/** Change the open equation's draft (its preview follows); the document is untouched until it closes. */
export const setMathDraft =
  (draft: string): Command =>
  (state, dispatch) => {
    if (!mathEditing(state)) return false;
    dispatch?.(withMeta(state.tr, { draft }));
    return true;
  };

/** Where the selection goes when an equation closes. */
export type MathExit = "before" | "after" | "select";

function close(state: EditorState, keep: boolean, exit: MathExit | undefined, dispatch?: (tr: Transaction) => void) {
  const editing = key.getState(state);
  const node = editing && state.doc.nodeAt(editing.pos);
  if (!editing || !isMathNode(node)) return false;
  if (!dispatch) return true;
  const tr = withMeta(state.tr, { close: true });
  const latex = keep ? editing.draft.trim() : node.attrs.latex;
  // An inline equation with no source has nothing to show, so it goes; an empty block stays, with
  // its placeholder, unless it was just made and is cancelled.
  const removed = !latex && (node.isInline || (!keep && editing.isNew));
  if (removed) tr.delete(editing.pos, editing.pos + node.nodeSize);
  else if (latex !== node.attrs.latex && editing.since !== undefined) {
    // A new equation's first source is one undo step with its going in: the node is replaced (a
    // step the history sees next to the insertion) as of the time it went in.
    tr.replaceWith(editing.pos, editing.pos + node.nodeSize, node.type.create({ ...node.attrs, latex }, node.content, node.marks));
    tr.setTime(editing.since);
  } else if (latex !== node.attrs.latex) tr.setNodeAttribute(editing.pos, "latex", latex);
  const where = exit ?? (node.isBlock ? "select" : "after");
  let selection: Selection;
  if (where === "select" && !removed) selection = NodeSelection.create(tr.doc, editing.pos);
  else {
    const pos = removed || where === "before" ? editing.pos : editing.pos + node.nodeSize;
    selection = TextSelection.near(tr.doc.resolve(tr.mapping.map(pos, where === "before" ? -1 : 1)), where === "before" ? -1 : 1);
  }
  dispatch(tr.setSelection(selection).scrollIntoView());
  return true;
}

/**
 * Close the open equation, keeping the draft as its source in one undoable change. By default the
 * cursor goes after an inline equation and a block stays selected; `exit` says otherwise. An
 * inline equation left empty is removed.
 */
export const commitMath =
  (exit?: MathExit): Command =>
  (state, dispatch) =>
    close(state, true, exit, dispatch);

/** Close the open equation as it was, with the cursor after it (or before). One just made and still empty is removed. */
export const cancelMath =
  (exit: "before" | "after" = "after"): Command =>
  (state, dispatch) =>
    close(state, false, exit, dispatch);

/**
 * Close the open equation the way leaving it should (Escape, or clicking away): an inline equation
 * goes back to what it was, a block keeps the draft and stays selected.
 */
export const closeMath = (): Command => (state, dispatch) => {
  const editing = mathEditing(state);
  const node = editing && state.doc.nodeAt(editing.pos);
  if (!node) return false;
  return node.isBlock ? commitMath("select")(state, dispatch) : cancelMath()(state, dispatch);
};
