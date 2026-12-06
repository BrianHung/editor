import {
  closeMediaPicker,
  editMediaCaption,
  insertMedia,
  openMediaPicker,
  removeMedia,
  type SelectedMedia,
  selectedMedia,
  setMediaAttrs,
  toggleMediaCaption,
} from "@editor-components/media";
import type { Command, EditorState } from "prosemirror-state";
import { NodeSelection } from "prosemirror-state";
import type { ImageAlign, ImageAttrs } from "./schema";

/** The image block the selection is on (selected whole, or with the cursor in its caption). */
export type SelectedImage = SelectedMedia;

/** The image block the selection is on, if it is on one. */
export const selectedImage = (state: EditorState): SelectedImage | null => selectedMedia(state, "image_block");

/** An image block's position: `pos`, or the selected image's. */
const imageAt = (state: EditorState, pos?: number) => {
  const at = pos ?? selectedImage(state)?.pos;
  return at !== undefined && state.doc.nodeAt(at)?.type.name === "image_block" ? at : undefined;
};

/**
 * An image block, selected, in place of an empty line or after the block the selection ends in.
 * With no `src` it waits for one, its picker open: the `/` menu's "Image".
 */
export const insertImage = (attrs: Partial<ImageAttrs> = {}): Command => insertMedia("image_block", attrs);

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

/** Change some of an image's attributes: its `src`, `alt`, `width` or `align`. Works on images in a line too. */
export const setImageAttrs =
  (pos: number, attrs: Partial<ImageAttrs>): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (node?.type.name === "image_block") return setMediaAttrs(pos, attrs)(state, dispatch);
    if (node?.type.name !== "image_inline") return false;
    if (dispatch) {
      const tr = state.tr;
      for (const [name, value] of Object.entries(attrs)) if (name in node.attrs) tr.setNodeAttribute(pos, name, value);
      if (state.selection instanceof NodeSelection && state.selection.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
      dispatch(tr);
    }
    return true;
  };

/** @deprecated Use `setMediaAlign(align)` from `@editor-components/media`. */
export const setImageAlign =
  (align: ImageAlign): Command =>
  (state, dispatch) => {
    const at = imageAt(state);
    return at !== undefined && setMediaAttrs(at, { align })(state, dispatch);
  };

/** @deprecated Use `editMediaCaption(pos?)` from `@editor-components/media`. */
export const editImageCaption =
  (pos?: number): Command =>
  (state, dispatch) => {
    const at = imageAt(state, pos);
    return at !== undefined && editMediaCaption(at)(state, dispatch);
  };

/** @deprecated Use `toggleMediaCaption()` from `@editor-components/media`. From a caption it now always goes back to the image. */
export const toggleImageCaption = (): Command => (state, dispatch) => !!selectedImage(state) && toggleMediaCaption()(state, dispatch);

/** @deprecated Use `removeMedia(pos?)` from `@editor-components/media`. */
export const removeImage =
  (pos?: number): Command =>
  (state, dispatch) => {
    const at = imageAt(state, pos);
    return at !== undefined && removeMedia(at)(state, dispatch);
  };

/** @deprecated Use `openMediaPicker(pos?)` from `@editor-components/media`. */
export const openImagePicker =
  (pos?: number): Command =>
  (state, dispatch) => {
    const at = imageAt(state, pos);
    return at !== undefined && openMediaPicker(at)(state, dispatch);
  };

/** @deprecated Use `closeMediaPicker()` from `@editor-components/media`. */
export const closeImagePicker = closeMediaPicker;
