import { union } from "@editor-components/core";
import { defineNodeComponent } from "@editor-components/react";
import { MathBlockView, MathInlineView } from "./views";

export * as MathEditor from "./editor";
export { type UseMathEditor, useMathEditor } from "./editor";
export { defaultMathLabels, MathBlockView, MathInlineView, MathLabels } from "./views";

/**
 * Equations rendered with KaTeX, previewing the source as it is edited; edited in place, the source
 * shows in the line. KaTeX is imported with the first equation drawn, in a chunk of its own; until
 * then an equation shows its source. Add with `defineMath()`, `MathEditor`'s parts in a popover to
 * edit them there (see `useMathEditor`), and KaTeX's stylesheet, `@editor-components/math/katex.css`.
 */
export function defineMathViews() {
  return union(defineNodeComponent("math_inline", MathInlineView), defineNodeComponent("math_block", MathBlockView));
}
