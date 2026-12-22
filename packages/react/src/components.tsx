import { editorError } from "@editor-components/core/internal";

import type { MarkViewComponentProps, NodeViewComponentProps } from "@handlewithcare/react-prosemirror";
import { type ComponentType, createContext, forwardRef, useContext } from "react";

export type { MarkViewComponentProps, NodeViewComponentProps };

declare module "@editor-components/core/binding" {
  /** Nodes and marks are drawn by React components, through react-prosemirror. */
  interface ComponentTypes {
    node: ComponentType<NodeViewComponentProps>;
    mark: ComponentType<MarkViewComponentProps>;
  }
}

/** What a node view component draws, as react-prosemirror hands it over: its node, `getPos` and decorations. */
export type NodeProps = NodeViewComponentProps["nodeProps"];

const NodeViewContext = createContext<NodeProps | null>(null);

/**
 * The `nodeProps` of the node view a component is in, its node, `getPos` and decorations: what a part of a
 * block (a caption, a toolbar) reads rather than taking `nodeProps`. Throws outside a component drawn
 * through `nodeComponents`. A component must pass its `ref` to its outer element, and
 * `nodeProps.contentDOMRef` to the element that holds `children` if the node has content.
 */
export function useNodeProps(): NodeProps {
  const props = useContext(NodeViewContext);
  if (!props) throw editorError("react/outside-node-view", "useNodeProps() is for a component inside a node view drawn through nodeComponents.of().");
  return props;
}

/** Each component with its node in context, one per component, so it keeps its identity and React keeps its state. */
const provided = new WeakMap<ComponentType<NodeViewComponentProps>, ComponentType<NodeViewComponentProps>>();

function withNodeView(View: ComponentType<NodeViewComponentProps>): ComponentType<NodeViewComponentProps> {
  let wrapped = provided.get(View);
  if (!wrapped) {
    wrapped = forwardRef<unknown, Omit<NodeViewComponentProps, "ref">>(function NodeView(props, ref) {
      return (
        <NodeViewContext.Provider value={props.nodeProps}>
          <View {...props} ref={ref} />
        </NodeViewContext.Provider>
      );
    });
    provided.set(View, wrapped);
  }
  return wrapped;
}

const nodeViewsCache = new WeakMap<Readonly<Record<string, ComponentType<NodeViewComponentProps>>>, Record<string, ComponentType<NodeViewComponentProps>>>();

/**
 * The node components `nodeComponents.of({ image: ImageView })` gave, each with its node in context
 * for `useNodeProps`: what `Editor.Root` hands react-prosemirror. The same record while `nodes` is.
 */
export function nodeViewsOf(nodes: Readonly<Record<string, ComponentType<NodeViewComponentProps>>>): Record<string, ComponentType<NodeViewComponentProps>> {
  let views = nodeViewsCache.get(nodes);
  if (!views) {
    views = Object.fromEntries(Object.entries(nodes).map(([name, component]) => [name, withNodeView(component)]));
    nodeViewsCache.set(nodes, views);
  }
  return views;
}
