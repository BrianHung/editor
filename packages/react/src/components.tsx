import { type Extension, union } from "@editor-components/core";
import { markComponents, nodeComponents } from "@editor-components/core/internal";
import { editorError } from "@editor-components/core/internal";
import type { MarkViewComponentProps, NodeViewComponentProps } from "@handlewithcare/react-prosemirror";
import { type ComponentType, createContext, forwardRef, useContext } from "react";

export type { MarkViewComponentProps, NodeViewComponentProps };

declare module "@editor-components/core" {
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
 * block (a caption, a toolbar) reads rather than taking `nodeProps`. Throws outside a component drawn by
 * `defineNodeComponents`.
 */
export function useNodeProps(): NodeProps {
  const props = useContext(NodeViewContext);
  if (!props) throw editorError("react/outside-node-view", "useNodeProps() is for a component inside a node view drawn by defineNodeComponents().");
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

/**
 * Draw node types with React components, through react-prosemirror's node view components:
 * `defineNodeComponents({ image: ImageView })`. A component must pass its `ref` to its outer element,
 * and `nodeProps.contentDOMRef` to the element that holds `children` if the node has content; the
 * parts inside it read them with `useNodeProps()`.
 */
export function defineNodeComponents(components: Readonly<Record<string, ComponentType<NodeViewComponentProps>>>): Extension {
  return union(...Object.entries(components).map(([name, component]) => nodeComponents.of({ name, component: withNodeView(component) })));
}

/** Draw mark types with React components: `defineMarkComponents({ link: LinkView })`. Each must pass its `ref` to the element that holds `children`. */
export function defineMarkComponents(components: Readonly<Record<string, ComponentType<MarkViewComponentProps>>>): Extension {
  return union(...Object.entries(components).map(([name, component]) => markComponents.of({ name, component })));
}
