import type { NodeViewComponentProps } from "@editor-components/react";
import { forwardRef, useCallback, useContext } from "react";
import { CodeBlockLabels } from "./labels";

/**
 * A code block's caption, the `figcaption` under its code: the document's text, edited as any text
 * is. Empty, it shows `captionPlaceholder` as `data-placeholder`.
 */
export const CodeCaptionView = forwardRef<HTMLElement, NodeViewComponentProps>(function CodeCaptionView({ nodeProps, children, ...props }, ref) {
  const labels = useContext(CodeBlockLabels);
  const empty = !nodeProps.node.content.size;
  const { contentDOMRef } = nodeProps;
  // The figcaption is both the node's element and the one that holds its text.
  const element = useCallback(
    (el: HTMLElement | null) => {
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
      if (typeof contentDOMRef === "function") contentDOMRef(el);
      else if (contentDOMRef) (contentDOMRef as { current: HTMLElement | null }).current = el;
    },
    [ref, contentDOMRef],
  );
  return (
    <figcaption {...props} ref={element} data-placeholder={empty ? labels.captionPlaceholder : undefined}>
      {children}
    </figcaption>
  );
});
