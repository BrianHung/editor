import { editorError, type Extension } from "@editor-components/core";
import type { NodeViewComponentProps } from "@editor-components/react";
import { type HeadingEntry, tableOfContents as baseTableOfContents } from "@editor-components/table-of-contents";
import type { ComponentType } from "react";
import { filteredTableOfContentsView, TableOfContentsView } from "./view";
import { nodeComponents } from "@editor-components/core/binding";

/** Options for `tableOfContents.views`. */
export interface TableOfContentsViewsOptions {
  /** The block's view: a component of your own built on `useTableOfContents`. Default `TableOfContentsView`. */
  component?: ComponentType<NodeViewComponentProps> | undefined;
  /**
   * Which headings `TableOfContentsView` lists: `(heading) => heading.level > 1` leaves out the
   * top-level headings. A view of your own passes its `filter` to `useTableOfContents` instead.
   */
  filter?: ((heading: HeadingEntry) => boolean) | undefined;
}

/** `tableOfContents()` from the root entry, drawn with React (`tableOfContents.views`). */
export function tableOfContents(options: TableOfContentsViewsOptions = {}): Extension {
  return [baseTableOfContents(), tableOfContents.views(options)];
}

/** The `table_of_contents` block drawn with React. */
tableOfContents.views = ({ component, filter }: TableOfContentsViewsOptions = {}) => {
  if (component && filter)
    throw editorError("table-of-contents/component-with-filter", "tableOfContents.views: a component of your own takes its filter through useTableOfContents.");
  return nodeComponents.of({ table_of_contents: component ?? (filter ? filteredTableOfContentsView(filter) : TableOfContentsView) });
};
