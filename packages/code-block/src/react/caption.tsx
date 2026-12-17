import { type NodeViewComponentProps, useMergedRef, usePhrase } from "@editor-components/react";
import { forwardRef } from "react";

/**
 * A code block's caption, the `figcaption` under its code: the document's text, edited as any text
 * is. Empty, it shows "Write a caption…" as `data-placeholder`.
 */
export const CodeCaptionView = forwardRef<HTMLElement, NodeViewComponentProps>(function CodeCaptionView({ nodeProps, children, ...props }, ref) {
  const say = usePhrase();
  const empty = !nodeProps.node.content.size;
  const { contentDOMRef } = nodeProps;
  // The figcaption is both the node's element and the one that holds its text.
  const element = useMergedRef(contentDOMRef, ref);
  return (
    <figcaption {...props} ref={element} data-placeholder={empty ? say("Write a caption…") : undefined}>
      {children}
    </figcaption>
  );
});
