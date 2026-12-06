import { union } from "@editor-components/core";
import { defineNodeComponent } from "@editor-components/react";
import { BookmarkView, EmbedView } from "./view";

export { type UseEmbedPicker, type UseEmbedToolbar, useEmbedPicker, useEmbedToolbar, usePastedLink } from "./hooks";
export { BookmarkView, defaultEmbedLabels, EmbedLabels, EmbedView, MIN_EMBED_HEIGHT, MIN_EMBED_WIDTH } from "./view";

/**
 * Embeds and bookmarks drawn with React, on `@editor-components/media/react`: the frame with its
 * provider's sandbox and handles to resize it, the bookmark's card, and the caption's placeholder.
 * Add with `defineEmbed()`; build a toolbar and the link picker from `useEmbedToolbar` and
 * `useEmbedPicker`.
 */
export function defineEmbedViews() {
  return union(defineNodeComponent("embed", EmbedView), defineNodeComponent("bookmark", BookmarkView));
}
