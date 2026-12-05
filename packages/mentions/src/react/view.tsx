import type { NodeViewComponentProps } from "@editor-components/react";
import { useIsNodeSelected } from "@handlewithcare/react-prosemirror";
import { forwardRef } from "react";

/**
 * A mention, showing its label. Unstyled: `[data-mention]`, with `data-kind`, `data-id`, and
 * `data-selected` while it is the selected node.
 */
export const MentionView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MentionView({ nodeProps, children: _, ...props }, ref) {
  const selected = useIsNodeSelected();
  const { id, kind, label } = nodeProps.node.attrs;
  return (
    <span {...props} ref={ref} contentEditable={false} data-mention="" data-kind={kind} data-id={id} data-selected={selected ? "" : undefined}>
      {label}
    </span>
  );
});
