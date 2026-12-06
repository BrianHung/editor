import { insertMedia, type SelectedMedia, selectedMedia, setMediaAttrs } from "@editor-components/media";
import type { Command, EditorState } from "prosemirror-state";
import { NodeSelection } from "prosemirror-state";
import type { ImageAttrs } from "./schema";

/** The image block the selection is on (selected whole, or with the cursor in its caption). */
export type SelectedImage = SelectedMedia;

/** The image block the selection is on, if it is on one. */
export const selectedImage = (state: EditorState): SelectedImage | null => selectedMedia(state, "image_block");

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
