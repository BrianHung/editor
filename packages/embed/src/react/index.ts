import { defineNodeComponents, type NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";
import { BookmarkView, EmbedView } from "./view";

export { type UseEmbedPicker, type UseEmbedToolbar, useEmbedPicker, useEmbedToolbar } from "./use-embed";
export { BookmarkView, defaultEmbedLabels, EmbedLabels, EmbedView } from "./view";

type View = ComponentType<NodeViewComponentProps>;

/** Embeds and bookmarks drawn with React, by `EmbedView` and `BookmarkView` or views of your own. */
export function defineEmbedViews({ component = EmbedView, bookmark = BookmarkView }: { component?: View; bookmark?: View } = {}) {
  return defineNodeComponents({ embed: component, bookmark });
}
