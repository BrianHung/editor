import type { Extension } from "@editor-components/core";
import { embed as baseEmbed, type EmbedOptions } from "@editor-components/embed";
import type { NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";
import { BookmarkView, EmbedView } from "./view";
import { nodeComponents } from "@editor-components/core/binding";

/** Options for `embed.views`. */
export interface EmbedViewsOptions {
  /** The view of an embed; `EmbedView` by default. */
  component?: ComponentType<NodeViewComponentProps> | undefined;
  /** The view of a bookmark; `BookmarkView` by default. */
  bookmark?: ComponentType<NodeViewComponentProps> | undefined;
}

/** `embed()` from the root entry, drawn with React (`embed.views`). */
export function embed(options: EmbedOptions & EmbedViewsOptions = {}): Extension {
  return [baseEmbed(options), embed.views(options)];
}

/** Embeds and bookmarks drawn with React, by `EmbedView` and `BookmarkView` or views of your own. */
embed.views = ({ component = EmbedView, bookmark = BookmarkView }: EmbedViewsOptions = {}) => nodeComponents.of({ embed: component, bookmark });
