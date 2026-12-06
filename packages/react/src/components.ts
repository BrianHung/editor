import { type Extension, defineComponent } from "@editor-components/core";
import type { MarkViewComponentProps, NodeViewComponentProps } from "@handlewithcare/react-prosemirror";
import type { ComponentType } from "react";

export type { MarkViewComponentProps, NodeViewComponentProps };

/**
 * Draw a node type with a React component, through react-prosemirror's node view components. The
 * component must pass its `ref` to its outer element, and `nodeProps.contentDOMRef` to the element
 * that holds `children` if the node has content.
 */
export function defineNodeComponent(name: string, component: ComponentType<NodeViewComponentProps>): Extension<never, never> {
  return defineComponent("node", name, component);
}

/** Draw a mark type with a React component; it must pass its `ref` to the element that holds `children`. */
export function defineMarkComponent(name: string, component: ComponentType<MarkViewComponentProps>): Extension<never, never> {
  return defineComponent("mark", name, component);
}
