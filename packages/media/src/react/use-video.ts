import { type UseMediaPicker, type UseMediaToolbar, useMediaPicker, useMediaToolbar } from "./use-media";

const VIDEO = ["video"] as const;

/** The video selected whole, or under the pointer, in the nearest `<Editor.Root>`, to build a video toolbar from. */
export const useVideoToolbar = (): UseMediaToolbar => useMediaToolbar({ types: VIDEO });

/** The video picker open in the nearest `<Editor.Root>`: Upload or a link. A video site's link makes an embed, with `defineEmbed`. */
export const useVideoPicker = (): UseMediaPicker => useMediaPicker({ types: VIDEO });
