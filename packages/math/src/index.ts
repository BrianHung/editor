import {
  Priority,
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
import { blockTypes, setBlockTypeKeepingAttrs, turnInto } from "@editor-components/extensions/block-types";
import { pastedBlockParsers, pastedInlineParsers } from "@editor-components/extensions/clipboard";
import { Plugin } from "prosemirror-state";
import { insertMathBlock, mathInlineFromSelection } from "./commands";
import {
  closeMath,
  type MathEditMode,
  mathArrow,
  mathClipboardPlugin,
  mathDelete,
  mathEditingPlugin,
  mathEnter,
  mathNewline,
  mathSelectAll,
  undoMathRule,
} from "./editing";
import { blockMathOnEnter, blockMathRule, inlineMathRules } from "./rules";
import { isDisplayed, mathBlockSpec, mathInlineSpec, texOf } from "./schema";

export { insertMathBlock } from "./commands";
export { mathBlockSpec, mathInlineSpec } from "./schema";
export {
  closeMath,
  closeMathTo,
  type MathEditing,
  type MathEditMode,
  type MathExit,
  type MathSelect,
  mathEditingOf,
  mathOpened,
  type OpenMathOptions,
  openMathAt,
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
  edit?: MathEditMode | undefined;
  /**
   * Whether there are inline equations, `math_inline`, as well as block ones. Default true. False
   * leaves out the node, the `$x^2$` rules, ⌘⌥E (`insertMathInline`) and the "Inline equation" block
   * type, for a host that can't store an inline node with text of its own: an equation is then
   * always a block.
   */
  inline?: boolean | undefined;
}

/**
 * The selected text in a line as an inline equation's source, or a new empty one open for editing: ⌘⌥E.
 * A toolbar button runs it too, with the same handlers. Move it with `insertMathInline.bind(keys)`,
 * or take it off with `insertMathInline.bind([])`.
 */
export const insertMathInline = defineCommand({ name: "insertMathInline", keys: ["Mod-Alt-e"], priority: Priority.high, fallback: mathInlineFromSelection });

/**
 * Math as nodes whose text is their TeX source, `math_inline` and `math_block`, made by `$…$`, `$$`
 * and ⌘⌥E and opened for editing in a popover or in place (`edit`).
 */
export function defineMath({ edit = "popover", inline = true }: MathOptions = {}) {
  return union(
    defineNodes({ math_block: mathBlockSpec }),
    defineInputRule(() => [blockMathRule()]),
    withPriority(deleteBackward.handler(undoMathRule), Priority.highest),
    // Below the history's Backspace, which takes a conversion back first.
    deleteBackward.handler(mathDelete(false)),
    deleteForward.handler(mathDelete(true)),
    // Plain text on the clipboard, unless another extension (Markdown) writes it.
    withPriority(definePlugin(mathClipboardPlugin()), Priority.low),
    pastedBlockParsers.of({
      source: "notion",
      type: "equation",
      toHTML: (b, ctx) => [ctx.el("div", { "data-node": "math_block" }, ctx.text(b, "title"))],
    }),
    // Above the base handlers, so Enter on a selected equation opens it rather than replacing it.
    withPriority(enter.handler(mathEnter), Priority.high),
    withPriority(enter.handler(blockMathOnEnter), Priority.high),
    withPriority(
      union(
        definePlugin(mathEditingPlugin(edit)),
        defineKeymap({
          "Shift-Enter": mathNewline,
          Escape: closeMath,
          "Mod-a": mathSelectAll,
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
      insert: insertMathBlock,
      // The block's text becomes the equation's TeX.
      turnInto: turnInto(setBlockTypeKeepingAttrs("math_block")),
    }),
    inline ? defineInlineMath() : definePlugin(inlineMathAsTex),
  );
}

/** Without inline equations, pasted inline math (KaTeX, Wikipedia, MathML) comes in as its TeX. */
const inlineMathAsTex = new Plugin({
  props: {
    transformPastedHTML(html, view) {
      if (!/katex|mwe-math|alttext/.test(html)) return html;
      const template = view.dom.ownerDocument.createElement("template");
      template.innerHTML = html;
      for (const dom of template.content.querySelectorAll("span.katex, span.mwe-math-element, math[alttext]")) {
        // Displayed math is a block equation's; math inside other math goes with it.
        if (dom.closest(".katex-display") || isDisplayed(dom) || dom.getAttribute("display") === "block" || !template.content.contains(dom)) continue;
        const tex = texOf(dom);
        if (tex !== null) dom.replaceWith(tex.trim());
      }
      return template.innerHTML;
    },
  },
});

/** Inline equations: the node, its rules, ⌘⌥E and its block type. */
const defineInlineMath = () =>
  union(
    defineNodes({ math_inline: mathInlineSpec }),
    defineInputRule(({ schema }) => inlineMathRules(schema)),
    insertMathInline.keymap,
    pastedInlineParsers.of({
      source: "notion",
      annotation: "e",
      toHTML: (tex, ctx) => (typeof tex === "string" ? ctx.el("span", { "data-node": "math_inline" }, tex) : null),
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
      insert: mathInlineFromSelection,
    }),
  );
