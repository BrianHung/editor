import type { MarkViewComponentProps, NodeViewComponentProps } from "@handlewithcare/react-prosemirror";
import type { EditorState } from "prosemirror-state";
import { type ComponentType, type CSSProperties, createContext, forwardRef, useContext, useMemo } from "react";
import { editorError, nodeAttributes } from "@editor-components/core";
import { type AttributeProps, attributesFor, joinProps } from "./attributes";
import { useEditorState } from "./hooks";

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

const allAttributes = (state: EditorState) => nodeAttributes.get(state);

/** What `useNodeView` gives: the node view's `nodeProps`, and the props the editor's `nodeAttributes` give it and its parts. */
export interface NodeView extends NodeProps {
  /**
   * The props `nodeAttributes` give the node's own element (`attrs()`), or one of its parts by name
   * (`attrs("code-header")`): `<pre {...joinProps(props, attrs())}>`. They change only with the node.
   */
  attrs: (name?: string) => AttributeProps;
  /**
   * Props for a part the view draws, by its `data-slot`: the slot, the style the part needs to work,
   * and what `nodeAttributes` gives that name: `<span {...part("bookmark-title", { whiteSpace: "nowrap" })}>`.
   */
  part: (slot: string, style?: CSSProperties) => Record<string, unknown>;
}

/**
 * The node view a component is in: its node, `getPos` and decorations, and the attributes a look
 * gives it and its parts. For the view's own component and for a part of a block inside it (a
 * caption, a header). Throws outside a component drawn through `nodeComponents`. A view passes its
 * `ref` to its outer element, and `contentDOMRef` to the element that holds `children` if the node has content.
 */
export function useNodeView(): NodeView {
  const props = useContext(NodeViewContext);
  if (!props) throw editorError("react/outside-node-view", "useNodeView() is for a component inside a node view drawn through nodeComponents.of().");
  const all = useEditorState(allAttributes);
  return useMemo(() => {
    const { node } = props;
    return {
      ...props,
      attrs: (name = node.type.name) => attributesFor(all, name, node),
      part: (slot, style) => {
        const own: { "data-slot": string; className?: string | undefined; style?: CSSProperties | undefined } = { "data-slot": slot, style };
        return joinProps(own, attributesFor(all, slot, node));
      },
    };
  }, [props, all]);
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
 * for `useNodeView`: what `Editor.Root` hands react-prosemirror. The same record while `nodes` is.
 */
export function nodeViewsOf(nodes: Readonly<Record<string, ComponentType<NodeViewComponentProps>>>): Record<string, ComponentType<NodeViewComponentProps>> {
  let views = nodeViewsCache.get(nodes);
  if (!views) {
    views = Object.fromEntries(Object.entries(nodes).map(([name, component]) => [name, withNodeView(component)]));
    nodeViewsCache.set(nodes, views);
  }
  return views;
}
