import { type Extension, facets } from "@editor-components/core";
import type { MarkViewComponentProps, NodeViewComponentProps } from "@handlewithcare/react-prosemirror";
import type { ComponentType } from "react";

export type { MarkViewComponentProps, NodeViewComponentProps };

declare module "@editor-components/core" {
  /** Nodes and marks are drawn by React components, through react-prosemirror. */
  interface ComponentTypes {
    node: ComponentType<NodeViewComponentProps>;
    mark: ComponentType<MarkViewComponentProps>;
  }
}

/**
 * Draw a node type with a React component, through react-prosemirror's node view components. The
 * component must pass its `ref` to its outer element, and `nodeProps.contentDOMRef` to the element
 * that holds `children` if the node has content.
 */
export function defineNodeComponent(name: string, component: ComponentType<NodeViewComponentProps>): Extension<never, never> {
  return facets.nodeComponents.of({ name, component });
}

/** Draw a mark type with a React component; it must pass its `ref` to the element that holds `children`. */
export function defineMarkComponent(name: string, component: ComponentType<MarkViewComponentProps>): Extension<never, never> {
  return facets.markComponents.of({ name, component });
}
