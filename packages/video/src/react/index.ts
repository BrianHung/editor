import { type UseMediaPicker, type UseMediaToolbar, useMediaPicker, useMediaToolbar } from "@editor-components/media/react";
import { defineNodeComponent } from "@editor-components/react";
import { VideoView } from "./view";

export { defaultVideoLabels, MIN_VIDEO_WIDTH, VideoLabels, VideoView } from "./view";

const VIDEO = ["video"] as const;

/** The video block selected whole, or under the pointer, in the nearest `<Editor.Root>`, to build a video toolbar from. */
export const useVideoToolbar = (): UseMediaToolbar => useMediaToolbar(VIDEO);

/** The video picker open in the nearest `<Editor.Root>`: Upload or a link. A video site's link makes an embed, with `defineEmbed`. */
export const useVideoPicker = (): UseMediaPicker => useMediaPicker(VIDEO);

/**
 * Video blocks drawn with React, on `@editor-components/media/react`: the browser's player, side
 * handles to resize it, the caption's placeholder, and a button to choose a video for an empty
 * block. Add with `defineVideo()`; build the toolbar and picker from `useVideoToolbar` and
 * `useVideoPicker`.
 */
export function defineVideoViews() {
  return defineNodeComponent("video", VideoView);
}
