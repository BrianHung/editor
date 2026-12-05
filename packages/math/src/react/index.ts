import { union } from "@editor-components/core";
import { defineNodeComponent } from "@editor-components/react";
import { MathBlockView, MathInlineView } from "./views";

export * as MathEditor from "./editor";
export { type UseMathEditor, useMathEditor } from "./editor";
export { type Rendered, renderMath } from "./render";
export { defaultMathLabels, MathBlockView, MathInlineView, MathLabels } from "./views";

/**
 * Equations rendered with KaTeX, previewing the draft while one is open. Add with `defineMath()`,
 * `MathEditor`'s parts in a popover to edit them (see `useMathEditor`), and KaTeX's stylesheet (`katex/dist/katex.min.css`).
 */
export function defineMathViews() {
  return union(defineNodeComponent("math_inline", MathInlineView), defineNodeComponent("math_block", MathBlockView));
}
