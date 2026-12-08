import { isSafeMediaSrc, videoAttrsOf } from "@editor-components/media";
import { defineNodeComponents, type NodeViewComponentProps } from "@editor-components/react";
import { type ComponentType, forwardRef, useContext } from "react";
import { Caption, Frame, Placeholder, Resize, Root, Shield, Status } from "./block";
import { useMediaBlock } from "./use-media-block";
import { MediaLabels } from "./labels";

/** The narrowest a dragged video gets, in CSS pixels. */
const MIN_VIDEO_WIDTH = 160;

/** The player, or the file uploading into it, with its handles; while another peer uploads it, only its status. */
function Player() {
  const block = useMediaBlock();
  const labels = useContext(MediaLabels);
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
 * the block and the next one plays. Unstyled; `[data-media][data-video]` has the `MediaBlock.Root` attributes.
 */
export const VideoView = forwardRef<HTMLElement, NodeViewComponentProps>(function VideoView({ nodeProps, children, ...props }, ref) {
  return (
    <Root {...props} ref={ref} nodeProps={nodeProps} kind="data-video" minWidth={MIN_VIDEO_WIDTH}>
      <Frame>
        <Player />
      </Frame>
      <Caption>{children}</Caption>
    </Root>
  );
});

/**
 * Videos drawn with React: `VideoView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Add with `defineVideo()`; build the toolbar and picker from `useVideoToolbar` and `useVideoPicker`.
 */
export function defineVideoViews({ component = VideoView }: { component?: ComponentType<NodeViewComponentProps> } = {}) {
  return defineNodeComponents({ video: component });
}
