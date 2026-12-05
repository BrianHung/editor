import { Priority, defineInputRule, defineKeymap, defineNodes, definePlugin, union, withPriority } from "@editor-components/core";
import { insertMathInline } from "./commands";
import { mathEditingPlugin, openSelectedMath } from "./editing";
import { blockMathRule, inlineMathRule } from "./rules";
import { mathBlock, mathInline } from "./schema";

export { insertMathBlock, insertMathInline } from "./commands";
export {
  cancelMath,
  closeMath,
  commitMath,
  MATH_DRAFT_ATTR,
  type MathEditing,
  type MathExit,
  mathEditing,
  openMath,
  openMathIn,
  openSelectedMath,
  setMathDraft,
} from "./editing";
export { mathBlock, mathInline } from "./schema";

/**
 * Math, as nodes holding TeX source: `math_inline` in a line and `math_block` on its own. `$$x^2$$`
 * makes inline math, `$$` and a space on an empty line a block, ⌘⇧E turns selected text into inline
 * math. Clicking an equation, arrowing onto an inline one, or Enter on a selected one, opens it for editing (`mathEditing`).
 *
 * The nodes render as their source. For rendered equations and an editor, add `defineMathViews()`
 * from `@editor-components/math/react`, or draw them yourself from `mathEditing`.
 */
export function defineMath() {
  return union(
    defineNodes({ math_inline: mathInline, math_block: mathBlock }),
    defineInputRule(({ schema }) => [inlineMathRule(schema), blockMathRule(schema)]),
    // Above the base keys, so Enter on a selected equation opens it rather than replacing it.
    withPriority(union(definePlugin(mathEditingPlugin()), defineKeymap({ "Mod-Shift-e": insertMathInline(), Enter: openSelectedMath() })), Priority.high),
  );
}
