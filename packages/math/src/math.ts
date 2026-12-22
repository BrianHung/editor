import { deleteBackward, deleteForward, enter, inputRule, keymap, nodeSpecs, plugins, Prec, union } from "@editor-components/core";
import { blockType, setBlockTypeKeepingAttrs, turnInto } from "@editor-components/extensions/block-types";
import { Plugin } from "prosemirror-state";
import { insertMathBlock, mathInlineFromSelection, insertMathInline } from "./commands";
import {
  closeMath,
  type MathEditMode,
  mathEditingPlugin,
  openMathAt,
  removeClosedEmpty,
  setMathSource,
  mathEditingOf,
  mathOpened,
  closeMathTo,
} from "./editing";
import { mathArrow, mathDelete, mathEnter, mathNewline, mathSelectAll, undoMathRule } from "./keys";
import { mathClipboardPlugin } from "./clipboard";
import { blockMathOnEnter, blockMathRule, inlineMathRules } from "./rules";
import { isDisplayed, mathBlockSpec, mathInlineSpec, texOf } from "./schema";
import { mathMarkdown } from "./markdown";

/** Options for `math`. */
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
   * leaves out the node, the `$x^2$` rules, ⌘⌥E (`math.insertInline`) and the "Inline equation" block
   * type, for a host that can't store an inline node with text of its own: an equation is then
   * always a block.
   */
  inline?: boolean | undefined;
}

/**
 * Math as nodes whose text is their TeX source, `math_inline` and `math_block`, made by `$…$`, `$$`
 * and ⌘⌥E and opened for editing in a popover or in place (`edit`).
 */
export function math({ edit = "popover", inline = true }: MathOptions = {}) {
  return union(
    nodeSpecs.of({ math_block: mathBlockSpec }),
    inputRule.of(() => [blockMathRule()]),
    Prec.highest(deleteBackward.handlers.of(undoMathRule)),
    // Below the history's Backspace, which takes a conversion back first.
    deleteBackward.handlers.of(mathDelete(false)),
    deleteForward.handlers.of(mathDelete(true)),
    // Plain text on the clipboard, unless another extension (Markdown) writes it.
    Prec.low(plugins.of(mathClipboardPlugin())),
    // Above the base handlers, so Enter on a selected equation opens it rather than replacing it.
    Prec.high(enter.handlers.of(mathEnter)),
    Prec.high(enter.handlers.of(blockMathOnEnter)),
    Prec.high(
      union(
        plugins.of(mathEditingPlugin(edit)),
        removeClosedEmpty(edit),
        keymap.of({
          "Shift-Enter": mathNewline,
          Escape: closeMath,
          "Mod-a": mathSelectAll,
          ArrowLeft: mathArrow("left"),
          ArrowRight: mathArrow("right"),
          ArrowUp: mathArrow("up"),
          ArrowDown: mathArrow("down"),
        }),
      ),
    ),
    blockType.of({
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
    inline ? defineInlineMath() : plugins.of(inlineMathAsTex),
    math.markdown,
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
    nodeSpecs.of({ math_inline: mathInlineSpec }),
    inputRule.of(({ schema }) => inlineMathRules(schema)),
    insertMathInline.keymap,
    blockType.of({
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

/**
 * Equations as TeX between dollars, as GitHub writes them: `$x^2$` in a line (`texInLine`), and `$$`
 * on the lines above and below one on its own. A `$` in text is escaped (`\$`), so it isn't read back
 * as math, and a digit right after an equation is a reference (`$x$&#50;`). A block with a line
 * ending in `$$` is a ```` ```math ```` fence.
 */
math.markdown = mathMarkdown;

/** Math on its own line, displayed and centered; otherwise as `mathInlineSpec`. Its source can span lines. */
math.blockSpec = mathBlockSpec;

/** Math inside a line, its TeX source the node's text: a `code` atom, rendered in HTML as a span holding the source. */
math.inlineSpec = mathInlineSpec;

/** Open the equation at `pos` for editing, with the cursor on `select` of its source. */
math.openAt = openMathAt;

/**
 * Set the open equation's source to `latex`, changing only the characters that differ, so an edit
 * from a field merges with another person's edit to the same equation. Fails when it is the source
 * already.
 */
math.setSource = setMathSource;

/** The equation open for editing, if any: the same object until it, its source or its place changes. */
math.editingOf = mathEditingOf;

/**
 * An equation opened in a popover, at its position: an event, heard with `onEffect` or
 * `useEffectListener`, so a popover's field starts afresh each time one opens, the same one again
 * included.
 */
math.opened = mathOpened;

/**
 * A block equation, open for editing: in place of an empty paragraph, or after the block the
 * selection ends in. A selected inline equation turns into a block one, keeping its source.
 */
math.insertBlock = insertMathBlock;

/**
 * Close the open equation, the cursor going after an inline equation and onto a block one, selected:
 * Escape. The source is already in the document; an inline equation left empty goes.
 */
math.close = closeMath;

/** Close the open equation with the cursor `exit`: before it, after it, or onto it, selected. */
math.closeTo = closeMathTo;

/**
 * The selected text in a line as an inline equation's source, or a new empty one open for editing: ⌘⌥E.
 * A toolbar button runs it too, with the same handlers. Move it with `math.insertInline.keys(keys)`,
 * or take it off with `math.insertInline.keys([])`.
 */
math.insertInline = insertMathInline;
