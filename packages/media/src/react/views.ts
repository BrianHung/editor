import type { NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";
import { union } from "@editor-components/core";
import { type MediaFileOptions, image as baseImage, video as baseVideo, file as baseFile } from "@editor-components/media";
import { ImageView } from "./image-view";
import { nodeComponents } from "@editor-components/core/binding";
import { VideoView } from "./video-view";
import { FileView } from "./file-view";

/** Options for `image.views`, `video.views` and `file.views`. */
export interface MediaViewsOptions {
  /** A view of your own, on `MediaBlock`'s parts; the package's view of that node by default. */
  component?: ComponentType<NodeViewComponentProps> | undefined;
}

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

/** `video()` from the root entry, drawn with React (`video.views`). */
export function video(options: MediaFileOptions & MediaViewsOptions = {}) {
  return union(baseVideo(options), video.views(options));
}

/**
 * Videos drawn with React: `VideoView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Build the toolbar and picker from `useVideoToolbar` and `useVideoPicker`.
 */
video.views = ({ component = VideoView }: MediaViewsOptions = {}) => nodeComponents.of({ video: component });

/** `file()` from the root entry, drawn with React (`file.views`). */
export function file(options: MediaFileOptions & MediaViewsOptions = {}) {
  return union(baseFile(options), file.views(options));
}

/**
 * File blocks drawn with React: `FileView`, or a view of your own (`component`) built on
 * `MediaBlock`'s parts (`MediaBlock.FileRow` among them) and `useFileBlock`. Build the picker from `useFilePicker`.
 */
file.views = ({ component = FileView }: MediaViewsOptions = {}) => nodeComponents.of({ file: component });
