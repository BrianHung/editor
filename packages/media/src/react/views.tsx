import type { Extension } from "@editor-components/core";
import { slotAttribute, usePart } from "@editor-components/react/utils";
import { type NodeViewComponentProps, type PartDataAttributes, type PartProps, usePhrase } from "@editor-components/react";
import { type ComponentType, forwardRef, useState } from "react";
import { type MediaFileOptions, image as baseImage, video as baseVideo, file as baseFile, mediaBlock } from "@editor-components/media";
import { nodeComponents } from "@editor-components/core/binding";
import { imageAttrsOf, videoAttrsOf } from "#internal";
import { Caption, Frame, LoadError, Placeholder, Resize, Root, Status, Shield } from "./block";
import { useMediaBlock } from "./use-media-block";
import type { BlockFile } from "./use-media";

/** The narrowest a dragged image gets, in CSS pixels. */
const MIN_IMAGE_WIDTH = 64;

/** The picture, or the file uploading into it, with its handles; while another peer uploads it, only its status; why, in its place, when its source doesn't load. */
function Picture() {
  const block = useMediaBlock();
  const say = usePhrase();
  // The source that didn't load: a new one is tried again.
  const [broken, setBroken] = useState<string | null>(null);
  const { alt, title } = imageAttrsOf(block.node);
  if (block.status === "empty") return <Placeholder>{say("Add an image")}</Placeholder>;
  if (block.src && block.src === broken)
    return (
      <>
        <LoadError />
        <Status />
      </>
    );
  return (
    <>
      {block.src && mediaBlock.isSafeSrc(block.src, "image") && (
        <img
          {...block.part("media-image")}
          src={block.src}
          alt={block.preview ? say("Uploading…") : (alt ?? undefined)}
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

/** The narrowest a dragged video gets, in CSS pixels. */
const MIN_VIDEO_WIDTH = 160;

/** The player, or the file uploading into it, with its handles; while another peer uploads it, only its status. */
function Player() {
  const block = useMediaBlock();
  const say = usePhrase();
  const { poster, title } = videoAttrsOf(block.node);
  if (block.status === "empty") return <Placeholder>{say("Embed or upload a video")}</Placeholder>;
  return (
    <>
      {mediaBlock.isSafeSrc(block.src, "video") && (
        <video
          {...block.part("media-video")}
          src={block.src}
          poster={poster && mediaBlock.isSafeSrc(poster, "image") ? poster : undefined}
          title={block.preview ? say("Uploading…") : (title ?? undefined)}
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

/** Props for `MediaBlock.FileRow`; its `children` follow the row's link (a menu of your own, say), once there is a file. */
export type FileRowProps = PartProps<"div">;

/**
 * The row of a file block, `[data-slot=file-row]`: its picker's button, its upload's
 * `[data-slot=file-progress]` and failure, or a link that downloads it, with `children` after it.
 */
export const FileRow = forwardRef<HTMLDivElement, FileRowProps>(function FileRow({ children, render, ...props }, ref) {
  const block = useMediaBlock();
  return usePart({
    base: useMediaBlock().part("file-row"),
    render,
    ref,
    props: {
      "data-slot": "file-row",
      ...props,
      children: (
        <>
          <FileLink />
          {block.status !== "empty" && children}
        </>
      ),
    },
  });
});

export const FileRowDataAttributes = {
  ...slotAttribute,
  /** Present while the block is selected. */
  selected: "data-selected",
  /** Where its file is: `empty`, `uploading`, `ready`, `failed` or `stale`. */
  status: "data-status",
} as const satisfies PartDataAttributes;

/** A file's name and size keep their spaces and never wrap. */
const PRE = { whiteSpace: "pre" } as const;

function FileLink() {
  const say = usePhrase();
  const block = useMediaBlock();
  const { part } = block;
  const file: Partial<BlockFile> = block.file ?? {};
  const name = <span {...part("file-name", PRE)}>{file.name}</span>;
  if (block.status === "empty") return <Placeholder>{say("Upload or embed a file")}</Placeholder>;
  if (block.status === "uploading")
    return (
      <span {...part("file-link")} role="status">
        {name}
        <progress {...part("file-progress")} aria-label={say("Uploading $1", file.name)} max={1} value={block.progress ?? undefined} />
      </span>
    );
  if (block.status === "failed" || block.status === "stale")
    return (
      <span {...part("file-link")} data-state={block.status}>
        {name}
        <span {...part("file-error")} role="alert">
          {block.status === "stale" ? say("Upload didn't finish") : say("Upload failed")}
        </span>
        {block.canRetry ? (
          <button type="button" {...part("file-retry")} disabled={!block.editable} onClick={block.retry}>
            {say("Retry")}
          </button>
        ) : (
          <button type="button" {...part("file-remove")} disabled={!block.editable} onClick={block.remove}>
            {say("Remove")}
          </button>
        )}
      </span>
    );
  return (
    <a {...part("file-link")} href={file.href} download={file.name} target="_blank" rel="noopener noreferrer" draggable={false}>
      {name}
      {file.sizeLabel && <span {...part("file-size", PRE)}>{file.sizeLabel}</span>}
    </a>
  );
}

/**
 * A file block, on `MediaBlock`'s parts: its `MediaBlock.FileRow` in a frame. Unstyled (a stylesheet draws the
 * icon before the name); `[data-slot=media-block][data-node=file]` has the `MediaBlock.Root` attributes.
 */
export const FileView = forwardRef<HTMLElement, NodeViewComponentProps>(function FileView({ nodeProps: _, children: __, ...props }, ref) {
  return (
    <Root {...props} ref={ref} fill>
      <Frame>
        <FileRow />
      </Frame>
    </Root>
  );
});

/** Options for `image.views`, `video.views` and `file.views`. */
export interface MediaViewsOptions {
  /** A view of your own, on `MediaBlock`'s parts; the package's view of that node by default. */
  component?: ComponentType<NodeViewComponentProps> | undefined;
}

/** `image()` from the root entry, drawn with React (`image.views`). */
export function image(options: MediaFileOptions & MediaViewsOptions = {}): Extension {
  return [baseImage(options), image.views(options)];
}

/**
 * Images drawn with React: `ImageView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Build the toolbar and picker from `useMediaToolbar("image")` and
 * `usePopup(mediaBlock.picker("image"))`. Images in a line keep their plain `<img>`.
 */
image.views = ({ component = ImageView }: MediaViewsOptions = {}) => nodeComponents.of({ image: component });

/** `video()` from the root entry, drawn with React (`video.views`). */
export function video(options: MediaFileOptions & MediaViewsOptions = {}): Extension {
  return [baseVideo(options), video.views(options)];
}

/**
 * Videos drawn with React: `VideoView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Build the toolbar and picker from `useMediaToolbar("video")` and `usePopup(mediaBlock.picker("video"))`.
 */
video.views = ({ component = VideoView }: MediaViewsOptions = {}) => nodeComponents.of({ video: component });

/** `file()` from the root entry, drawn with React (`file.views`). */
export function file(options: MediaFileOptions & MediaViewsOptions = {}): Extension {
  return [baseFile(options), file.views(options)];
}

/**
 * File blocks drawn with React: `FileView`, or a view of your own (`component`) built on
 * `MediaBlock`'s parts (`MediaBlock.FileRow` among them) and `useMediaBlock().file`. Build the picker from `usePopup(mediaBlock.picker("file"))`.
 */
file.views = ({ component = FileView }: MediaViewsOptions = {}) => nodeComponents.of({ file: component });
