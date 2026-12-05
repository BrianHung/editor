import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";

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

type Meta = { open: MathEditing } | { draft: string } | { close: true };

const key = new PluginKey<MathEditing | null>("math-editing");

const isMath = (state: EditorState, pos: number) => {
  const name = state.doc.nodeAt(pos)?.type.name;
  return name === "math_inline" || name === "math_block";
};

/** The equation open for editing, if any. */
export const mathEditing = (state: EditorState): MathEditing | null => key.getState(state) ?? null;

/** Tracks the open equation, and opens one when it is clicked. */
export const mathEditingPlugin = () =>
  new Plugin<MathEditing | null>({
    key,
    props: {
      handleClickOn: (view, _pos, node, nodePos) =>
        (node.type.name === "math_inline" || node.type.name === "math_block") && openMath(nodePos)(view.state, view.dispatch),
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
        if (pos.deleted || !isMath(state, pos.pos)) return null;
        const draft = meta && "draft" in meta ? meta.draft : editing.draft;
        return pos.pos === editing.pos && draft === editing.draft ? editing : { ...editing, pos: pos.pos, draft };
      },
    },
  });

const withMeta = (tr: Transaction, meta: Meta) => tr.setMeta(key, meta);

/** Select the equation at `pos` in `tr`'s document and open it for editing, with its source as the draft. */
export function openMathIn(tr: Transaction, pos: number, isNew = false): Transaction {
  const node = tr.doc.nodeAt(pos);
  if (!node) throw new RangeError(`No equation at ${pos}.`);
  return withMeta(tr.setSelection(NodeSelection.create(tr.doc, pos)), { open: { pos, draft: node.attrs.latex, isNew } });
}

/** Open the equation at `pos` for editing, with its source as the draft. */
export const openMath =
  (pos: number): Command =>
  (state, dispatch) => {
    if (!isMath(state, pos)) return false;
    dispatch?.(openMathIn(state.tr, pos));
    return true;
  };

/** Open the selected equation (Enter on a selected one). */
export const openSelectedMath = (): Command => (state, dispatch) =>
  state.selection instanceof NodeSelection ? openMath(state.selection.from)(state, dispatch) : false;

/** Change the open equation's draft (its preview follows); the document is untouched until `commitMath`. */
export const setMathDraft =
  (draft: string): Command =>
  (state, dispatch) => {
    if (!mathEditing(state)) return false;
    dispatch?.(withMeta(state.tr, { draft }));
    return true;
  };

/**
 * Close the open equation, keeping the draft as its source in one undoable change, with the cursor
 * after it. An inline equation left empty is removed, as there is nothing to show; an empty block
 * stays, showing its placeholder.
 */
export const commitMath = (): Command => (state, dispatch) => {
  const editing = mathEditing(state);
  const node = editing && state.doc.nodeAt(editing.pos);
  if (!editing || !node) return false;
  if (!dispatch) return true;
  const latex = editing.draft.trim();
  const tr = withMeta(state.tr, { close: true });
  if (!latex && node.isInline) tr.delete(editing.pos, editing.pos + node.nodeSize);
  else if (latex !== node.attrs.latex) tr.setNodeAttribute(editing.pos, "latex", latex);
  const after = tr.mapping.map(editing.pos + node.nodeSize);
  dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(after))).scrollIntoView());
  return true;
};

/** Close the open equation as it was. One just made and still empty is removed. */
export const cancelMath = (): Command => (state, dispatch) => {
  const editing = mathEditing(state);
  const node = editing && state.doc.nodeAt(editing.pos);
  if (!editing || !node) return false;
  if (!dispatch) return true;
  const tr = withMeta(state.tr, { close: true });
  const removed = editing.isNew && !node.attrs.latex;
  if (removed) tr.delete(editing.pos, editing.pos + node.nodeSize);
  const after = removed ? editing.pos : editing.pos + node.nodeSize;
  dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(tr.mapping.map(after)))).scrollIntoView());
  return true;
};
