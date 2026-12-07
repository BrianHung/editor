import { union } from "@editor-components/core";
import { defineNodeComponent, type NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";
import { BookmarkView, EmbedView } from "./view";

export { type UseEmbedPicker, type UseEmbedToolbar, useEmbedPicker, useEmbedToolbar, usePastedLink } from "./use-embed";
export { BookmarkView, defaultEmbedLabels, EmbedLabels, EmbedView } from "./view";

type View = ComponentType<NodeViewComponentProps>;

/**
 * Embeds and bookmarks drawn with React, on `@editor-components/media/react`: the frame with its
 * provider's sandbox and handles to resize it, the bookmark's card, and the caption's placeholder.
 * Pass views of your own (`component`, `bookmark`) built on `MediaBlock`'s parts to draw them your
 * way. Add with `defineEmbed()`; build a toolbar and the link picker from `useEmbedToolbar` and `useEmbedPicker`.
 */
export function defineEmbedViews({ component = EmbedView, bookmark = BookmarkView }: { component?: View; bookmark?: View } = {}) {
  return union(defineNodeComponent("embed", component), defineNodeComponent("bookmark", bookmark));
}
