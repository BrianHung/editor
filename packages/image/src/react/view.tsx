import { PREVIEW_ATTR } from "@editor-components/media";
import { MediaBlock, useMediaBlockContext } from "@editor-components/media/react";
import type { NodeViewComponentProps } from "@editor-components/react";
import { createContext, forwardRef, useContext } from "react";

/** The words an image block shows. */
export interface ImageLabels {
  /** A block with no image yet: the button that opens its picker. */
  addImage: string;
  /** An empty caption with the cursor in it. */
  caption: string;
  /** A block uploading its image, for screen readers. */
  uploading: string;
}

/** The English labels. */
export const defaultImageLabels: ImageLabels = { addImage: "Add an image", caption: "Write a caption…", uploading: "Uploading image" };

/** Other words for an image block: wrap the editor in `<ImageLabels.Provider value={…}>`. */
export const ImageLabels = createContext<ImageLabels>(defaultImageLabels);

/** The narrowest a dragged image gets, in CSS pixels. */
export const MIN_IMAGE_WIDTH = 64;

type Props = NodeViewComponentProps & { [PREVIEW_ATTR]?: string; "data-placeholder"?: string };

function Picture() {
  const block = useMediaBlockContext();
  const labels = useContext(ImageLabels);
  const { alt, title } = block.node.attrs as { alt: string | null; title: string | null };
  return <img src={block.src} alt={block.preview ? labels.uploading : (alt ?? undefined)} title={title ?? undefined} draggable={false} />;
}

/**
 * An image block, on `MediaBlock`'s parts: the image with a handle on each side to resize it, its
 * caption below, and a button that opens the picker of a block with no image. Unstyled;
 * `[data-media][data-image-block]` has the `MediaBlock.Root` attributes, and inside are
 * `[data-slot=media-frame]`, `[data-slot=media-resize][data-side]`, `[data-slot=media-placeholder]`
 * and the `figcaption`.
 */
export const ImageBlockView = forwardRef<HTMLElement, Props>(function ImageBlockView({ nodeProps, children, ...props }, ref) {
  const labels = useContext(ImageLabels);
  const empty = !props[PREVIEW_ATTR] && !nodeProps.node.attrs.src;
  return (
    <MediaBlock.Root {...props} ref={ref} nodeProps={nodeProps} kind="data-image-block" minWidth={MIN_IMAGE_WIDTH}>
      <MediaBlock.Frame>
        {empty ? (
          <MediaBlock.Placeholder>{labels.addImage}</MediaBlock.Placeholder>
        ) : (
          <>
            <Picture />
            <MediaBlock.Resize side="left" />
            <MediaBlock.Resize side="right" />
          </>
        )}
      </MediaBlock.Frame>
      <MediaBlock.Caption nodeProps={nodeProps} placeholder={labels.caption}>
        {children}
      </MediaBlock.Caption>
    </MediaBlock.Root>
  );
});
