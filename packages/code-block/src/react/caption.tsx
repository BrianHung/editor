import type { NodeViewComponentProps } from "@editor-components/react";
import { forwardRef, useContext } from "react";
import { CodeBlockLabels } from "./labels";

/**
 * A code block's caption, the `figcaption` under its code: the document's text, edited as any text
 * is. Empty, it shows `captionPlaceholder` as `data-placeholder`.
 */
export const CodeCaptionView = forwardRef<HTMLElement, NodeViewComponentProps>(function CodeCaptionView({ nodeProps, children, ...props }, ref) {
  const labels = useContext(CodeBlockLabels);
  const empty = !nodeProps.node.content.size;
  return (
    <figcaption {...props} ref={ref} data-placeholder={empty ? labels.captionPlaceholder : undefined}>
      {children}
    </figcaption>
  );
});
