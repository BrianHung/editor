import { nodeComponents } from "@editor-components/core";
import { type NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";
import { BookmarkView, EmbedView } from "./view";

export { type UseEmbedPicker, type UseEmbedToolbar, useEmbedPicker, useEmbedToolbar } from "./use-embed";
export { BookmarkView, EmbedLabels, EmbedView } from "./view";

/** Options for `defineEmbedViews`. */
export interface EmbedViewsOptions {
  /** The view of an embed; `EmbedView` by default. */
  component?: ComponentType<NodeViewComponentProps> | undefined;
  /** The view of a bookmark; `BookmarkView` by default. */
  bookmark?: ComponentType<NodeViewComponentProps> | undefined;
}

/** Embeds and bookmarks drawn with React, by `EmbedView` and `BookmarkView` or views of your own. */
export function defineEmbedViews({ component = EmbedView, bookmark = BookmarkView }: EmbedViewsOptions = {}) {
  return nodeComponents.of({ embed: component, bookmark });
}
