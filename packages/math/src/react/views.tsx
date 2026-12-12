import type { NodeViewComponentProps } from "@editor-components/react";
import { forwardRef } from "react";
import { useMath } from "./use-math";

/**
 * Inline math, rendered with KaTeX. Unstyled: `[data-node=math_inline]`, with `data-empty`,
 * `data-editing` (`"popover"` or `"in-place"`) and `data-invalid`, and `data-loading` while KaTeX
 * loads, when it shows its source; with nothing to render it holds a `[data-slot=math-placeholder]`.
 */
export const MathInlineView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MathInlineView(all, ref) {
  const { props, source, render } = useMath(all, false);
  return (
    <span {...props} ref={ref} data-node="math_inline">
      {render}
      {source}
    </span>
  );
});

/** Block math, rendered with KaTeX in display mode, its preview under its source while edited in place. Unstyled: `[data-node=math_block]`, with the same states. */
export const MathBlockView = forwardRef<HTMLDivElement, NodeViewComponentProps>(function MathBlockView(all, ref) {
  const { props, source, render } = useMath(all, true);
  return (
    <div {...props} ref={ref} data-node="math_block">
      {source}
      {render}
    </div>
  );
});
