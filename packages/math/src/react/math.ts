import { union } from "@editor-components/core";
import { math as baseMath, type MathOptions } from "@editor-components/math";
import { MathBlockView, MathInlineView } from "./views";
import { nodeComponents } from "@editor-components/core/binding";

/** `math()` from the root entry, drawn with React (`math.views`). */
export function math(options: MathOptions = {}) {
  return union(baseMath(options), math.views);
}

/**
 * Equations rendered with KaTeX, previewing the source as it is edited; edited in place, the source
 * shows in the line. KaTeX is imported with the first equation drawn, in a chunk of its own; until
 * then an equation shows its source. Add `MathEditor`'s parts in a popover to edit them there (see
 * `useMathEditor`), and KaTeX's stylesheet, `@editor-components/math/katex.css`.
 */
math.views = nodeComponents.of({ math_inline: MathInlineView, math_block: MathBlockView });
