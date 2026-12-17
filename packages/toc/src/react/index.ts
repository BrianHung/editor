import { nodeComponents } from "@editor-components/core";
import { type NodeViewComponentProps } from "@editor-components/react";
import type { Heading } from "@editor-components/toc";
import type { ComponentType } from "react";
import { filteredTableOfContentsView, TableOfContentsView } from "./view";
import { editorError } from "@editor-components/core/internal";

export { type UseActiveHeadingOptions, useActiveHeading } from "./use-active-heading";
export { TableOfContentsLabels } from "./labels";
export { type UseTableOfContents, type UseTableOfContentsOptions, useHeadings, useTableOfContents } from "./use-table-of-contents";
export { TableOfContentsView, type TableOfContentsViewProps } from "./view";

/** Options for `defineTableOfContentsViews`. */
export interface TableOfContentsViewsOptions {
  /** The block's view: a component of your own built on `useTableOfContents`. Default `TableOfContentsView`. */
  component?: ComponentType<NodeViewComponentProps> | undefined;
  /**
   * Which headings `TableOfContentsView` lists: `(heading) => heading.level > 1` leaves out the
   * top-level headings. A view of your own passes its `filter` to `useTableOfContents` instead.
   */
  filter?: ((heading: Heading) => boolean) | undefined;
}

/** Draw the `table_of_contents` block with React. Add with `tableOfContents()`. */
export function defineTableOfContentsViews({ component, filter }: TableOfContentsViewsOptions = {}) {
  if (component && filter)
    throw editorError("toc/component-with-filter", "defineTableOfContentsViews: a component of your own takes its filter through useTableOfContents.");
  return nodeComponents.of({ table_of_contents: component ?? (filter ? filteredTableOfContentsView(filter) : TableOfContentsView) });
}
