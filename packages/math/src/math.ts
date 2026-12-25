import { deleteBackward, deleteForward, enter, inputRule, keymap, nodeSpecs, plugin, Prec, isDOMElement, type Extension } from "@editor-components/core";
import { blockType, setBlockTypeKeepingAttrs, turnInto } from "@editor-components/extensions/block-types";
import { Plugin } from "prosemirror-state";
import {
  insertMathBlock,
  mathInlineFromSelection,
  insertMathInline,
  closeMath,
  type MathEditMode,
  mathEditingPlugin,
  mathEditMode,
  openMathAt,
  removeClosedEmpty,
  setMathSource,
  mathEditingOf,
  mathEditor,
  mathOpened,
  closeMathTo,
  mathArrow,
  mathDelete,
  mathEnter,
  mathNewline,
  mathSelectAll,
  undoMathRule,
  mathClipboardPlugin,
  blockMathOnEnter,
  blockMathRule,
  inlineMathRules,
} from "./editing";
import { Fragment, type NodeSpec, type Schema, type TagParseRule } from "prosemirror-model";
import { markdownRule, htmlElement, type MarkdownItPlugin } from "@editor-components/markdown/rules";
import { tex } from "@mdit/plugin-tex";

/** The TeX source of rendered math: KaTeX's annotation, MathML's alt text, or a MediaWiki image's alt. */
function texOf(dom: Element): string | null {
  return (
    dom.querySelector('annotation[encoding="application/x-tex"]')?.textContent ??
    (dom.matches("math[alttext]") ? dom : dom.querySelector("math[alttext]"))?.getAttribute("alttext") ??
    dom.querySelector("img[alt]")?.getAttribute("alt") ??
    null
  );
}

/** Wikipedia marks displayed math by its fallback image's class; the element is a span either way. */
const isDisplayed = (dom: Element) => dom.querySelector(".mwe-math-fallback-image-display") !== null;

/** MathML shown as a block. */
const isBlockMath = (dom: Element) => dom.getAttribute("display") === "block";

/**
 * A rule that reads rendered math (KaTeX, MathML, Wikipedia) from elements matching `tag`, its TeX
 * as the node's text. The rendered markup inside is never parsed as content.
 */
const rendered = (tag: string, accept: (dom: HTMLElement) => boolean = () => true, priority?: number): TagParseRule => ({
  tag,
  ...(priority === undefined ? {} : { priority }),
  getAttrs: (dom) => (accept(dom) && texOf(dom) !== null ? null : false),
  getContent: (dom, schema: Schema) => {
    const tex = isDOMElement(dom) ? texOf(dom)?.trim() : undefined;
    return tex ? Fragment.from(schema.text(tex)) : Fragment.empty;
  },
});

const mathInlineSpec: NodeSpec = {
  group: "inline",
  inline: true,
  content: "text*",
  marks: "",
  code: true,
  atom: true,
  selectable: true,
  parseDOM: [
    { tag: "span[data-node=math-inline]", preserveWhitespace: "full" },
    rendered("span.katex"),
    rendered("span.mwe-math-element", (dom) => !isDisplayed(dom)),
    rendered("math[alttext]", (dom) => !isBlockMath(dom)),
  ],
  toDOM: () => ["span", { "data-node": "math-inline" }, 0],
};

const mathBlockSpec: NodeSpec = {
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  atom: true,
  selectable: true,
  defining: true,
  // Above the inline rules: KaTeX's displayed math is a .katex inside a .katex-display.
  parseDOM: [
    { tag: "div[data-node=math-block]", preserveWhitespace: "full" },
    rendered("span.katex-display", undefined, 60),
    rendered("span.mwe-math-element", isDisplayed, 60),
    rendered("math[alttext]", isBlockMath, 60),
  ],
  toDOM: () => ["div", { "data-node": "math-block" }, 0],
};

/** `<span data-node="math-inline">`, the equation's HTML, read as the equation. */
const element = htmlElement("html_math_inline", (tag, attrs) => tag === "span" && attrs["data-node"] === "math-inline", { atom: true });

/** ```` ```math ```` reads as a block equation, as GitHub shows it. */
const mathFence: MarkdownItPlugin = (md) => {
  md.core.ruler.push("math_fence", (state) => {
    for (const token of state.tokens) if (token.type === "fence" && token.info.trim() === "math") token.type = "math_block";
  });
};

/** Backslashes right before `end` in `src`. */
function backslashesBefore(src: string, end: number): number {
  let count = 0;
  while (src.charCodeAt(end - count - 1) === 0x5c) count++;
  return count;
}

/**
 * `$…$` in a line, as pandoc reads it: no space after the opening `$`, none before the closing one
 * and no digit after it (`$5 and $6`, `$5-$10` stay text), and a `\$` inside is the TeX's own. In
 * place of @mdit/plugin-tex's rule, which wants no letter or digit outside the dollars either, so an
 * equation against a word (`US$x$`) couldn't be written with them.
 */
const inlineDollars: MarkdownItPlugin = (md) => {
  const { isWhiteSpace } = md.utils;
  const isDigit = (code: number) => code >= 0x30 && code <= 0x39;
  md.inline.ruler.at("math_inline_dollar", (state, silent) => {
    const { src, pos, posMax } = state;
    const first = src.charCodeAt(pos + 1);
    if (src.charCodeAt(pos) !== 0x24 || pos + 1 >= posMax || first === 0x24 || isWhiteSpace(first)) return false;
    for (let end = src.indexOf("$", pos + 2); end !== -1 && end < posMax; end = src.indexOf("$", end + 1)) {
      if (backslashesBefore(src, end) % 2 || isWhiteSpace(src.charCodeAt(end - 1)) || isDigit(src.charCodeAt(end + 1))) continue;
      if (!silent) {
        const token = state.push("math_inline", "math", 0);
        token.markup = "$";
        token.content = src.slice(pos + 1, end);
      }
      state.pos = end + 1;
      return true;
    }
    return false;
  });
};

/**
 * TeX as `$…$` keeps it, on one line: a line break as a space, which TeX reads it as; each `$` not
 * already escaped escaped, and a backslash ending it doubled, so neither closes it early or late; and
 * trimmed, as a closing `$` can't have a space before it.
 */
const texInLine = (tex: string) =>
  tex
    .replace(/[ \t]*\r?\n[ \t]*/g, " ")
    .trim()
    .replace(/(?<!\\)((?:\\\\)*)\$/g, (_, backslashes: string) => `${backslashes}\\$`)
    .replace(/(?<!\\)\\(?:\\\\)*$/, (end) => `${end}\\`);

const mathMarkdown = markdownRule.of({
  nodes: {
    math_inline: (state, node) => {
      // An empty equation has nothing to write: `$$` would read back as text.
      const tex = texInLine(node.textContent);
      if (tex) state.text(`$${tex}$`, false);
    },
    // The fences with `write` and the source with `text`, as prosemirror-markdown's `code_block`:
    // inside a quote or a list, each line of the source gets the quote's `> ` or the item's indent.
    math_block: (state, node) => {
      const source = node.textContent.trim();
      const fence = /\$\$[ \t]*$/m.test(source) ? "`".repeat(Math.max(3, ...[...source.matchAll(/`{3,}/g)].map((m) => m[0].length + 1))) : null;
      state.write(fence ? `${fence}math\n` : "$$\n");
      state.text(source, false);
      state.write("\n");
      state.write(fence ?? "$$");
      state.closeBlock(node);
    },
  },
  tokens: {
    // The TeX is the node's text: open the node, add the token's content, close it.
    math_inline: { block: "math_inline", noCloseToken: true },
    html_math_inline: { block: "math_inline", noCloseToken: true },
    math_block: { block: "math_block", noCloseToken: true },
  },
  plugins: [(md) => md.use(tex, { render: (content) => content }), inlineDollars, element, mathFence],
  escape: /\$/,
  escapeAfter: { math_inline: /\d/ },
});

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
export function math({ edit = "popover", inline = true }: MathOptions = {}): Extension {
  return [
    nodeSpecs.of({ math_block: mathBlockSpec }),
    inputRule.compute([], () => [blockMathRule()]),
    Prec.highest(deleteBackward.handler.of(undoMathRule)),
    // Below the history's Backspace, which takes a conversion back first.
    deleteBackward.handler.of(mathDelete(false)),
    deleteForward.handler.of(mathDelete(true)),
    // Plain text on the clipboard, unless another extension (Markdown) writes it.
    Prec.low(plugin.of(mathClipboardPlugin())),
    // Above the base handlers, so Enter on a selected equation opens it rather than replacing it.
    Prec.high(enter.handler.of(mathEnter)),
    Prec.high(enter.handler.of(blockMathOnEnter)),
    Prec.high([
      plugin.of(mathEditingPlugin(edit)),
      mathEditMode.of(edit),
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
    ]),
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
    inline ? defineInlineMath() : plugin.of(inlineMathAsTex),
    math.markdown,
  ];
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
const defineInlineMath = () => [
  nodeSpecs.of({ math_inline: mathInlineSpec }),
  inputRule.compute([], ({ schema }) => inlineMathRules(schema)),
  insertMathInline.keyBinding,
  blockType.of({
    id: "math-inline",
    title: "Inline equation",
    description: "Insert an equation in a line.",
    group: "math",
    keywords: ["math", "tex", "latex", "katex"],
    icon: "mathInline",
    command: insertMathInline,
    node: "math_inline",
    insert: mathInlineFromSelection,
  }),
];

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
math.setLatex = setMathSource;

/** The equation open for editing, if any: the same object until it, its source or its place changes. */
math.editingOf = mathEditingOf;

/**
 * An equation opened in a popover, at its position: an event, heard with `effectListener` or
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
 * The equation open in a popover, as a popup at it: `usePopup(math.editor)` in React. Its `target`
 * is `editingOf`'s (`latex`, `block`); `math.setLatex` changes the source, and `math.closeTo(exit)`
 * closes it with the cursor before or after it. `MathEditor`'s parts in `/react` are built on it.
 */
math.editor = mathEditor;

/**
 * The selected text in a line as an inline equation's source, or a new empty one open for editing: ⌘⌥E.
 * A toolbar button runs it too, with the same handlers. Move it with `math.insertInline.keys(keys)`,
 * or take it off with `math.insertInline.keys([])`.
 */
math.insertInline = insertMathInline;
