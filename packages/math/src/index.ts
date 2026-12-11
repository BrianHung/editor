import {
  Priority,
  blockTypes,
  defineCommand,
  defineInputRule,
  defineKeymap,
  defineNodes,
  definePlugin,
  deleteBackward,
  deleteForward,
  enter,
  union,
  withPriority,
} from "@editor-components/core";
import { insertMathBlock, insertMathInline } from "./commands";
import {
  type MathEditMode,
  mathArrow,
  mathClipboardPlugin,
  mathDelete,
  mathEditingPlugin,
  mathEnter,
  mathEscape,
  mathNewline,
  mathSelectAll,
  undoMathRule,
} from "./editing";
import { blockMathOnEnter, blockMathRule, inlineMathRules } from "./rules";
import { mathBlock, mathInline } from "./schema";

export { insertMathBlock, insertMathInline } from "./commands";
export { mathBlock, mathInline } from "./schema";
export {
  closeMath,
  type MathEditing,
  type MathEditMode,
  type MathExit,
  type MathSelect,
  mathEditingOf,
  mathEditModeOf,
  openMath,
  setMathSource,
} from "./editing";

/** Options for `defineMath`. */
export interface MathOptions {
  /**
   * Where an equation's TeX is edited. `"popover"` (the default): in a field anchored to the
   * equation, `MathEditor`'s parts from the `/react` entry, while the equation previews as you type.
   * `"in-place"`: in the line itself, the source standing where the equation was while the cursor
   * is in it.
   */
  edit?: MathEditMode;
}

/**
 * The selected text as an inline equation, or a new empty one (`insertMathInline()`): ⌘⌥E. Move it
 * with `makeInlineMath.bind(keys)`, or take it off with `makeInlineMath.bind([])`.
 */
export const makeInlineMath = defineCommand({ name: "makeInlineMath", keys: ["Mod-Alt-e"], priority: Priority.high, fallback: insertMathInline() });

/**
 * Math, as nodes whose text is their TeX source: `math_inline` in a line and `math_block` on its
 * own. `$x^2$` or `$$x^2$$` closed in a line makes inline math; `$$` and a space or Enter on an
 * empty line, a block; ⌘⌥E (`makeInlineMath`) turns selected text into inline math. Backspace right after takes the
 * conversion back. Clicking an equation, an arrow key onto one, or Enter on a selected one opens it
 * for editing (`mathEditingOf`), in a popover or in place (`edit`); Enter, Escape or an arrow key off
 * either end of its source closes it.
 *
 * The nodes render as their source. For rendered equations and the popover's field, add
 * `defineMathViews()` from `@editor-components/math/react`.
 */
export function defineMath({ edit = "popover" }: MathOptions = {}) {
  return union(
    defineNodes({ math_inline: mathInline, math_block: mathBlock }),
    defineInputRule(({ schema }) => [...inlineMathRules(schema), blockMathRule()]),
    withPriority(deleteBackward.handler(undoMathRule()), Priority.highest),
    // Below the history's Backspace, which takes a conversion back first.
    deleteBackward.handler(mathDelete(false)),
    deleteForward.handler(mathDelete(true)),
    // Plain text on the clipboard, unless another extension (Markdown) writes it.
    withPriority(definePlugin(mathClipboardPlugin()), Priority.low),
    // Above the base handlers, so Enter on a selected equation opens it rather than replacing it.
    withPriority(enter.handler(mathEnter()), Priority.high),
    withPriority(enter.handler(blockMathOnEnter()), Priority.high),
    makeInlineMath.keymap,
    withPriority(
      union(
        definePlugin(mathEditingPlugin(edit)),
        defineKeymap({
          "Shift-Enter": mathNewline(),
          Escape: mathEscape(),
          "Mod-a": mathSelectAll(),
          ArrowLeft: mathArrow("left"),
          ArrowRight: mathArrow("right"),
          ArrowUp: mathArrow("up"),
          ArrowDown: mathArrow("down"),
        }),
      ),
      Priority.high,
    ),
    blockTypes.of({
      id: "math-block",
      title: "Block equation",
      description: "Display a standalone equation.",
      group: "math",
      keywords: ["math", "tex", "latex", "katex"],
      icon: "mathBlock",
      markdown: "$$",
      node: "math_block",
      insert: insertMathBlock(),
    }),
    blockTypes.of({
      id: "math-inline",
      title: "Inline equation",
      description: "Insert an equation in a line.",
      group: "math",
      keywords: ["math", "tex", "latex", "katex"],
      icon: "mathInline",
      keys: "Mod-Alt-e",
      node: "math_inline",
      insert: insertMathInline(),
    }),
  );
}
