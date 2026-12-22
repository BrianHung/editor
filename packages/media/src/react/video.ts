import { union } from "@editor-components/core";
import { type MediaFileOptions, video as baseVideo } from "@editor-components/media";
import type { MediaViewsOptions } from "./views";
import { VideoView } from "./video-view";
import { nodeComponents } from "@editor-components/core/binding";

/** `video()` from the root entry, drawn with React (`video.views`). */
export function video(options: MediaFileOptions & MediaViewsOptions = {}) {
  return union(baseVideo(options), video.views(options));
}

/**
 * Videos drawn with React: `VideoView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Build the toolbar and picker from `useVideoToolbar` and `useVideoPicker`.
 */
video.views = ({ component = VideoView }: MediaViewsOptions = {}) => nodeComponents.of({ video: component });
