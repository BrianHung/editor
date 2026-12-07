import { imageAttrsOf } from "@editor-components/media";
import { defineNodeComponent, type NodeViewComponentProps, shallowEqual, useEditorState, useEditorView } from "@editor-components/react";
import { NodeSelection } from "prosemirror-state";
import { type ComponentType, forwardRef, useCallback, useContext } from "react";
import { Caption, Frame, Placeholder, Resize, Root, Status, useMediaBlockContext } from "./block";
import { type UseMediaPicker, type UseMediaToolbar, useMediaPicker, useMediaToolbar } from "./hooks";
import { MediaLabels } from "./labels";

/** The narrowest a dragged image gets, in CSS pixels. */
const MIN_IMAGE_WIDTH = 64;

/** The picture, or the file uploading into it, with its handles; while another peer uploads it, only its status. */
function Picture() {
  const block = useMediaBlockContext();
  const labels = useContext(MediaLabels);
  const { alt, title } = imageAttrsOf(block.node);
  if (block.status === "empty") return <Placeholder>{labels.addImage}</Placeholder>;
  return (
    <>
      {block.src && <img src={block.src} alt={block.preview ? labels.uploading : (alt ?? undefined)} title={title ?? undefined} draggable={false} />}
      <Status />
      <Resize side="left" />
      <Resize side="right" />
    </>
  );
}

/**
 * An image, on `MediaBlock`'s parts: the picture with a handle on each side to resize it, its
 * caption below, the upload's status, and a button that opens the picker of an image waiting for
 * one. Unstyled; `[data-media][data-image]` has the `MediaBlock.Root` attributes, and inside are
 * `[data-slot=media-frame]`, `[data-slot=media-resize][data-side]`, `[data-slot=media-status]`,
 * `[data-slot=media-placeholder]` and the `figcaption`.
 */
export const ImageView = forwardRef<HTMLElement, NodeViewComponentProps>(function ImageView({ nodeProps, children, ...props }, ref) {
  return (
    <Root {...props} ref={ref} nodeProps={nodeProps} kind="data-image" minWidth={MIN_IMAGE_WIDTH}>
      <Frame>
        <Picture />
      </Frame>
      <Caption nodeProps={nodeProps}>{children}</Caption>
    </Root>
  );
});

/**
 * Images drawn with React: `ImageView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Add with `defineImage()`; build the toolbar and picker from `useImageToolbar` and
 * `useImagePicker`. Images in a line keep their plain `<img>`.
 */
export function defineImageViews({ component = ImageView }: { component?: ComponentType<NodeViewComponentProps> } = {}) {
  return defineNodeComponent("image", component);
}

const IMAGE = ["image"] as const;

/** The image a toolbar is for, and what can be done to it: the media toolbar, with alt text. */
export interface UseImageToolbar extends UseMediaToolbar {
  /** Its text alternative: `null` until written, `""` for a decorative image. */
  alt: string | null;
  /** Its text alternative; `""` marks it decorative. Keeps the image selected. */
  setAlt: (alt: string) => void;
}

/** The image selected whole, or under the pointer, in the nearest `<Editor.Root>`, to build an image toolbar from. */
export function useImageToolbar(): UseImageToolbar {
  const view = useEditorView();
  const toolbar = useMediaToolbar(IMAGE);
  const { pos } = toolbar;
  const alt = useEditorState((state) => {
    const node = pos === null ? null : state.doc.nodeAt(pos);
    return node ? imageAttrsOf(node).alt : null;
  }, shallowEqual);
  return {
    ...toolbar,
    alt,
    setAlt: useCallback(
      (alt: string) => {
        if (pos === null || !view) return;
        const tr = view.state.tr.setNodeAttribute(pos, "alt", alt);
        view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
        view.focus();
      },
      [view, pos],
    ),
  };
}

/** The open image picker: the media picker, with the alt text the image has. */
export interface UseImagePicker extends UseMediaPicker {
  /** The alt text the image has, to start the field from. */
  alt: string | null;
}

/** The image picker open in the nearest `<Editor.Root>`. It has no look: put your own fields in a popover while `open`. */
export function useImagePicker(): UseImagePicker {
  const picker = useMediaPicker(IMAGE);
  const { pos } = picker;
  const alt = useEditorState((state) => {
    const node = pos === null ? null : state.doc.nodeAt(pos);
    return node ? imageAttrsOf(node).alt : null;
  });
  return { ...picker, alt };
}
