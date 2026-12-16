import type { NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";

/** Options for `defineImageViews`, `defineVideoViews` and `defineFileViews`. */
export interface MediaViewsOptions {
  /** A view of your own, on `MediaBlock`'s parts; the package's view of that node by default. */
  component?: ComponentType<NodeViewComponentProps> | undefined;
}
