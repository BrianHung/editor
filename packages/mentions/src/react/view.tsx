import type { NodeViewComponentProps } from "@editor-components/react";
import { useIsNodeSelected } from "@handlewithcare/react-prosemirror";
import { forwardRef } from "react";

/**
 * A mention, reading as its plain text (`@Ada Lovelace`). Unstyled: `[data-mention]`, with
 * `data-kind`, `data-id`, and `data-selected` while it is the selected node; its prefix (`@`) is
 * `[data-mention-prefix]`.
 */
export const MentionView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MentionView({ nodeProps, children: _, ...props }, ref) {
  const selected = useIsNodeSelected();
  const { node } = nodeProps;
  const { id, kind, label } = node.attrs;
  const text: string = node.type.spec.leafText?.(node) ?? label;
  const prefix = text.endsWith(label) ? text.slice(0, text.length - label.length) : "";
  return (
    <span {...props} ref={ref} contentEditable={false} data-mention="" data-kind={kind} data-id={id} data-selected={selected ? "" : undefined}>
      {prefix && <span data-mention-prefix="">{prefix}</span>}
      {label}
    </span>
  );
});
