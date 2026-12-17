import { nodeComponents, union } from "@editor-components/core";
import { isSafeMediaSrc, type MediaFileOptions, video as baseVideo } from "@editor-components/media";
import { videoAttrsOf } from "#internal";
import type { NodeViewComponentProps } from "@editor-components/react";
import { forwardRef } from "react";
import { Caption, Frame, Placeholder, Resize, Root, Shield, Status } from "./block";
import { useMediaBlock } from "./use-media-block";
import { useMediaLabels } from "./labels";
import type { MediaViewsOptions } from "./views";

/** The narrowest a dragged video gets, in CSS pixels. */
const MIN_VIDEO_WIDTH = 160;

/** The player, or the file uploading into it, with its handles; while another peer uploads it, only its status. */
function Player() {
  const block = useMediaBlock();
  const labels = useMediaLabels();
  const { poster, title } = videoAttrsOf(block.node);
  if (block.status === "empty") return <Placeholder>{labels.addVideo}</Placeholder>;
  return (
    <>
      {isSafeMediaSrc(block.src, "video") && (
        // biome-ignore lint/a11y/useMediaCaption: the block's caption is the figure's; captions for speech come with the file.
        <video
          src={block.src}
          poster={poster && isSafeMediaSrc(poster, "image") ? poster : undefined}
          title={block.preview ? labels.uploading : (title ?? undefined)}
          controls
          preload="metadata"
          playsInline
          draggable={false}
        />
      )}
      <Status />
      {block.status === "ready" && <Shield />}
      <Resize side="left" />
      <Resize side="right" />
    </>
  );
}

/**
 * A video, on `MediaBlock`'s parts: the browser's player with a handle on each side to resize it,
 * its caption below, the upload's status, and a button that opens the picker of a video waiting for
 * one. Until the block is selected, a shield over the player takes the pointer, so a click selects
 * the block and the next one plays. Unstyled; `[data-slot=media-block][data-node=video]` has the `MediaBlock.Root` attributes.
 */
export const VideoView = forwardRef<HTMLElement, NodeViewComponentProps>(function VideoView({ nodeProps: _, children, ...props }, ref) {
  return (
    <Root {...props} ref={ref} minWidth={MIN_VIDEO_WIDTH}>
      <Frame>
        <Player />
      </Frame>
      <Caption>{children}</Caption>
    </Root>
  );
});

/** `video()` from the root entry, drawn with React (`video.views`). */
export function video(options: MediaFileOptions & MediaViewsOptions = {}) {
  return union(baseVideo(options), video.views(options));
}

/**
 * Videos drawn with React: `VideoView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Build the toolbar and picker from `useVideoToolbar` and `useVideoPicker`.
 */
video.views = ({ component = VideoView }: MediaViewsOptions = {}) => nodeComponents.of({ video: component });
