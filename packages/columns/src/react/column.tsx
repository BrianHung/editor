import { defineNodeComponents, type NodeViewComponentProps } from "@editor-components/react";
import { useIgnoreMutation, useMergedDOMRefs } from "@handlewithcare/react-prosemirror";
import { forwardRef, useRef } from "react";

/** A column in `Editor.Root`, as `ColumnView` is in a plain view: drawn as its spec draws it, its style left to a resize. */
const Column = forwardRef<HTMLDivElement, NodeViewComponentProps>(function Column({ nodeProps, ...props }, ref) {
  const own = useRef<HTMLDivElement | null>(null);
  const { width } = nodeProps.node.attrs;
  const style: Record<"--editor-column-width", string> | null = typeof width === "number" ? { "--editor-column-width": String(width) } : null;
  useIgnoreMutation((_view, record) => record.type === "attributes" && record.target === own.current && record.attributeName === "style");
  return (
    <div
      {...props}
      ref={useMergedDOMRefs(ref, own, nodeProps.contentDOMRef)}
      data-node="column"
      data-width={typeof width === "number" ? String(width) : undefined}
      style={{ ...props.style, ...style }}
    />
  );
});

/** The column's view in `Editor.Root`, which `useColumnResize` adds while it is mounted. */
export const columnComponents = defineNodeComponents({ column: Column });
