import type { Node } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import { blockImagePoint, setImagePicker } from "./plugin";
import type { ImageAlign, ImageAttrs } from "./schema";

/** The image block the selection is on (selected whole, or with the cursor in its caption). */
export interface SelectedImage {
  pos: number;
  node: Node;
  /** The cursor is in its caption, rather than the image selected whole. */
  inCaption: boolean;
}

/** The image block the selection is on, if it is on one. */
export function selectedImage(state: EditorState): SelectedImage | null {
  const { selection } = state;
  if (selection instanceof NodeSelection && selection.node.type.name === "image_block") return { pos: selection.from, node: selection.node, inCaption: false };
  const { $from, $to } = selection;
  if ($from.depth > 0 && $from.parent.type.name === "image_block" && $from.sameParent($to)) return { pos: $from.before(), node: $from.parent, inCaption: true };
  return null;
}

const isImageAt = (state: EditorState, pos: number) => state.doc.nodeAt(pos)?.type.name === "image_block";

/**
 * An image block, selected, in place of an empty line or after the block the selection ends in.
 * With no `src` it waits for one, its picker open: the `/` menu's "Image".
 */
export const insertImage =
  (attrs: Partial<ImageAttrs> = {}): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.image_block;
    const at = type && blockImagePoint(state, state.selection.to);
    if (!type || at == null) return false;
    if (!dispatch) return true;
    const { $from } = state.selection;
    const tr = state.tr;
    // An empty line the image goes before is the line it was asked for on: it gives way to the image.
    const emptyLine = $from.parent.isTextblock && !$from.parent.content.size && $from.depth > 0 && $from.before() === at;
    const image = type.create(attrs);
    tr.replaceWith(at, emptyLine ? at + $from.parent.nodeSize : at, image);
    // Keep a line below it to write on.
    const after = at + image.nodeSize;
    if (emptyLine && after === tr.doc.resolve(after).end() && state.schema.nodes.paragraph) tr.insert(after, state.schema.nodes.paragraph.create());
    tr.setSelection(NodeSelection.create(tr.doc, at));
    if (!attrs.src) setImagePicker(tr, at);
    dispatch(tr.scrollIntoView());
    return true;
  };

/** An image in the line, in place of the selection. */
export const insertImageInline =
  (attrs: { src: string; alt?: string | null; title?: string | null }): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.image_inline;
    const { $from } = state.selection;
    if (!type || !$from.parent.inlineContent || !$from.parent.type.contentMatch.matchType(type)) return false;
    dispatch?.(state.tr.replaceSelectionWith(type.create(attrs)).scrollIntoView());
    return true;
  };

/** Change some of an image's attributes: its `src`, `alt`, `width` or `align`. */
export const setImageAttrs =
  (pos: number, attrs: Partial<ImageAttrs>): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (!node || (node.type.name !== "image_block" && node.type.name !== "image_inline")) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const [name, value] of Object.entries(attrs)) if (name in node.attrs) tr.setNodeAttribute(pos, name, value);
      // Keep the image selected as it was.
      if (state.selection instanceof NodeSelection && state.selection.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
      dispatch(tr);
    }
    return true;
  };

/** Align the selected image block; `full` spans the column. */
export const setImageAlign =
  (align: ImageAlign): Command =>
  (state, dispatch) => {
    const image = selectedImage(state);
    return !!image && setImageAttrs(image.pos, { align })(state, dispatch);
  };

/** Put the cursor at the end of an image block's caption, which shows while it is there. */
export const editImageCaption =
  (pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? selectedImage(state)?.pos;
    if (at === undefined || !isImageAt(state, at)) return false;
    const node = state.doc.nodeAt(at)!;
    dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, at + 1 + node.content.size)).scrollIntoView());
    return true;
  };

/**
 * ⌘⌥M: from a selected image to its caption; from an empty caption back to the image, which hides
 * it again.
 */
export const toggleImageCaption = (): Command => (state, dispatch) => {
  const image = selectedImage(state);
  if (!image) return false;
  if (!image.inCaption) return editImageCaption(image.pos)(state, dispatch);
  if (image.node.content.size) return false;
  dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, image.pos)));
  return true;
};

/** Remove the selected image block, the cursor going to the nearest line. */
export const removeImage =
  (pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? selectedImage(state)?.pos;
    if (at === undefined || !isImageAt(state, at)) return false;
    if (dispatch) {
      const tr = state.tr.delete(at, at + state.doc.nodeAt(at)!.nodeSize);
      tr.setSelection(Selection.near(tr.doc.resolve(Math.min(at, tr.doc.content.size))));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Open the picker (Upload, Link) of an image block: to add its image, or replace it. */
export const openImagePicker =
  (pos?: number): Command =>
  (state, dispatch) => {
    const at = pos ?? selectedImage(state)?.pos;
    if (at === undefined || !isImageAt(state, at)) return false;
    dispatch?.(setImagePicker(state.tr, at));
    return true;
  };

/** Close the image picker. */
export const closeImagePicker = (): Command => (state, dispatch) => {
  dispatch?.(setImagePicker(state.tr, null));
  return true;
};
