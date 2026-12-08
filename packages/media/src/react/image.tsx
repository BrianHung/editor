import { imageAttrsOf } from "@editor-components/media";
import { defineNodeComponents, type NodeViewComponentProps } from "@editor-components/react";
import { type ComponentType, forwardRef, useContext } from "react";
import { Caption, Frame, Placeholder, Resize, Root, Status } from "./block";
import { useMediaBlock } from "./use-media-block";
import { MediaLabels } from "./labels";

/** The narrowest a dragged image gets, in CSS pixels. */
const MIN_IMAGE_WIDTH = 64;

/** The picture, or the file uploading into it, with its handles; while another peer uploads it, only its status. */
function Picture() {
  const block = useMediaBlock();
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
      <Caption>{children}</Caption>
    </Root>
  );
});

/**
 * Images drawn with React: `ImageView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Add with `defineImage()`; build the toolbar and picker from `useImageToolbar` and
 * `useImagePicker`. Images in a line keep their plain `<img>`.
 */
export function defineImageViews({ component = ImageView }: { component?: ComponentType<NodeViewComponentProps> } = {}) {
  return defineNodeComponents({ image: component });
}
