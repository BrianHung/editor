import { nodeComponents, union } from "@editor-components/core";
import { imageAttrsOf } from "#internal";
import { isSafeMediaSrc, type MediaFileOptions, image as baseImage } from "@editor-components/media";
import type { NodeViewComponentProps } from "@editor-components/react";
import { forwardRef, useState } from "react";
import { Caption, Frame, LoadError, Placeholder, Resize, Root, Status } from "./block";
import { useMediaBlock } from "./use-media-block";
import { useMediaLabels } from "./labels";
import type { MediaViewsOptions } from "./views";

/** The narrowest a dragged image gets, in CSS pixels. */
const MIN_IMAGE_WIDTH = 64;

/** The picture, or the file uploading into it, with its handles; while another peer uploads it, only its status; why, in its place, when its source doesn't load. */
function Picture() {
  const block = useMediaBlock();
  const labels = useMediaLabels();
  // The source that didn't load: a new one is tried again.
  const [broken, setBroken] = useState<string | null>(null);
  const { alt, title } = imageAttrsOf(block.node);
  if (block.status === "empty") return <Placeholder>{labels.addImage}</Placeholder>;
  if (block.src && block.src === broken)
    return (
      <>
        <LoadError />
        <Status />
      </>
    );
  return (
    <>
      {block.src && isSafeMediaSrc(block.src, "image") && (
        <img
          src={block.src}
          alt={block.preview ? labels.uploading : (alt ?? undefined)}
          title={title ?? undefined}
          draggable={false}
          onError={() => setBroken(block.src)}
        />
      )}
      <Status />
      <Resize side="left" />
      <Resize side="right" />
    </>
  );
}

/**
 * An image, on `MediaBlock`'s parts: the picture with a handle on each side to resize it, its
 * caption below, the upload's status, and a button that opens the picker of an image waiting for
 * one. Unstyled; `[data-slot=media-block][data-node=image]` has the `MediaBlock.Root` attributes, and inside are
 * `[data-slot=media-frame]`, `[data-slot=media-resize][data-side]`, `[data-slot=media-status]`,
 * `[data-slot=media-placeholder]`, `[data-slot=media-error]` and the `figcaption`.
 */
export const ImageView = forwardRef<HTMLElement, NodeViewComponentProps>(function ImageView({ nodeProps: _, children, ...props }, ref) {
  return (
    <Root {...props} ref={ref} minWidth={MIN_IMAGE_WIDTH}>
      <Frame>
        <Picture />
      </Frame>
      <Caption>{children}</Caption>
    </Root>
  );
});

/** `image()` from the root entry, drawn with React (`image.views`). */
export function image(options: MediaFileOptions & MediaViewsOptions = {}) {
  return union(baseImage(options), image.views(options));
}

/**
 * Images drawn with React: `ImageView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Build the toolbar and picker from `useImageToolbar` and
 * `useImagePicker`. Images in a line keep their plain `<img>`.
 */
image.views = ({ component = ImageView }: MediaViewsOptions = {}) => nodeComponents.of({ image: component });
