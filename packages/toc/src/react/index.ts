import { defineNodeComponent, type NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";
import { TableOfContentsView, withBlock } from "./view";

export { type ActiveHeadingOptions, useActiveHeading } from "./use-active-heading";
export { defaultTableOfContentsLabels, TableOfContentsLabels } from "./labels";
export { type UseTableOfContents, useHeadings, useTableOfContents } from "./use-table-of-contents";
export { TableOfContentsView } from "./view";

/** Options for `defineTableOfContentsViews`. */
export interface TableOfContentsViewsOptions {
  /** The block's view: a component of your own built on `useTableOfContents`. Default `TableOfContentsView`. */
  component?: ComponentType<NodeViewComponentProps>;
}

/** Draw the `table_of_contents` block with React. Add with `defineTableOfContents()`. */
export function defineTableOfContentsViews({ component = TableOfContentsView }: TableOfContentsViewsOptions = {}) {
  return defineNodeComponent("table_of_contents", withBlock(component));
}
