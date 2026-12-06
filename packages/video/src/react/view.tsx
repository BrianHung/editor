import { PREVIEW_ATTR } from "@editor-components/media";
import { MediaBlock, useMediaBlockContext } from "@editor-components/media/react";
import type { NodeViewComponentProps } from "@editor-components/react";
import { createContext, forwardRef, useContext } from "react";
import { isSafeVideoSrc } from "@editor-components/video";

/** The words a video block shows. */
export interface VideoLabels {
  /** A block with no video yet: the button that opens its picker. */
  addVideo: string;
  /** An empty caption with the cursor in it. */
  caption: string;
  /** A block uploading its video, for screen readers. */
  uploading: string;
}

/** The English labels. */
export const defaultVideoLabels: VideoLabels = { addVideo: "Embed or upload a video", caption: "Write a caption…", uploading: "Uploading video" };

/** Other words for a video block: wrap the editor in `<VideoLabels.Provider value={…}>`. */
export const VideoLabels = createContext<VideoLabels>(defaultVideoLabels);

/** The narrowest a dragged video gets, in CSS pixels. */
export const MIN_VIDEO_WIDTH = 160;

type Props = NodeViewComponentProps & { [PREVIEW_ATTR]?: string; "data-placeholder"?: string };

function Player() {
  const block = useMediaBlockContext();
  const labels = useContext(VideoLabels);
  const { poster, title } = block.node.attrs as { poster: string | null; title: string | null };
  if (!isSafeVideoSrc(block.src)) return null;
  return (
    // biome-ignore lint/a11y/useMediaCaption: the block's caption is the figure's; captions for speech come with the file.
    <video
      src={block.src}
      poster={poster && isSafeVideoSrc(poster) ? poster : undefined}
      title={block.preview ? labels.uploading : (title ?? undefined)}
      controls
      preload="metadata"
      playsInline
      draggable={false}
    />
  );
}

/**
 * A video block, on `MediaBlock`'s parts: the browser's player with a handle on each side to resize
 * it, its caption below, and a button that opens the picker of a block with no video. Until the
 * block is selected, a shield over the player takes the pointer, so a click selects the block and
 * the next one plays. Unstyled; `[data-media][data-video]` has the `MediaBlock.Root` attributes.
 */
export const VideoView = forwardRef<HTMLElement, Props>(function VideoView({ nodeProps, children, ...props }, ref) {
  const labels = useContext(VideoLabels);
  const empty = !props[PREVIEW_ATTR] && !nodeProps.node.attrs.src;
  return (
    <MediaBlock.Root {...props} ref={ref} nodeProps={nodeProps} kind="data-video" minWidth={MIN_VIDEO_WIDTH}>
      <MediaBlock.Frame>
        {empty ? (
          <MediaBlock.Placeholder>{labels.addVideo}</MediaBlock.Placeholder>
        ) : (
          <>
            <Player />
            <MediaBlock.Shield />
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
