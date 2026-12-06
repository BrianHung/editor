import { defineNodeComponent, type NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";
import { TableOfContentsView } from "./view";

export { type ActiveHeadingOptions, useActiveHeading } from "./active";
export {
  defaultTableOfContentsLabels,
  TableOfContentsLabels,
  TableOfContentsView,
  type UseTableOfContents,
  useHeadings,
  useTableOfContents,
} from "./view";

/**
 * Draw the `table_of_contents` block with React: `TableOfContentsView`, or a component of your own
 * built on `useTableOfContents`. Add with `defineTableOfContents()`.
 */
export function defineTableOfContentsViews(component: ComponentType<NodeViewComponentProps> = TableOfContentsView) {
  return defineNodeComponent("table_of_contents", component);
}
