import { isElement } from "@editor-components/core";
import { Fragment, type NodeSpec, type Schema, type TagParseRule } from "prosemirror-model";

/** The TeX source of rendered math: KaTeX's annotation, MathML's alt text, or a MediaWiki image's alt. */
function texOf(dom: Element): string | null {
  return (
    dom.querySelector('annotation[encoding="application/x-tex"]')?.textContent ??
    dom.querySelector("math[alttext]")?.getAttribute("alttext") ??
    dom.querySelector("img[alt]")?.getAttribute("alt") ??
    null
  );
}

/** Wikipedia marks displayed math by its fallback image's class; the element is a span either way. */
const isDisplayed = (dom: Element) => dom.querySelector(".mwe-math-fallback-image-display") !== null;

/**
 * A rule that reads rendered math (KaTeX, MathML, Wikipedia) from elements matching `tag`, its TeX
 * as the node's text. The rendered markup inside is never parsed as content.
 */
const rendered = (tag: string, accept: (dom: HTMLElement) => boolean = () => true, priority?: number): TagParseRule => ({
  tag,
  ...(priority === undefined ? {} : { priority }),
  getAttrs: (dom) => (accept(dom) && texOf(dom) !== null ? null : false),
  getContent: (dom, schema: Schema) => {
    const tex = isElement(dom) ? texOf(dom)?.trim() : undefined;
    return tex ? Fragment.from(schema.text(tex)) : Fragment.empty;
  },
});

/**
 * Math inside a line. Its TeX source is the node's text, so typing in it, undo and collaboration
 * work on characters as in any text: two people editing one equation merge, rather than one
 * overwriting the other. In HTML it is a span holding the source, so copied HTML and `getText`
 * read as the TeX, and pasted KaTeX, MathML and Wikipedia math come back in as their source.
 *
 * `code` keeps other input rules (`*italic*`, `->`, `:emoji`) out of the source; `atom` makes it
 * one unit to the cursor and to Backspace, opened for editing rather than walked into.
 */
export const mathInline: NodeSpec = {
  group: "inline",
  inline: true,
  content: "text*",
  marks: "",
  code: true,
  atom: true,
  selectable: true,
  parseDOM: [
    { tag: "span[data-node=math_inline]", preserveWhitespace: "full" },
    rendered("span.katex"),
    rendered("span.mwe-math-element", (dom) => !isDisplayed(dom)),
  ],
  toDOM: () => ["span", { "data-node": "math_inline" }, 0],
};

/** Math on its own line, displayed and centered; otherwise as `mathInline`. Its source can span lines. */
export const mathBlock: NodeSpec = {
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  atom: true,
  selectable: true,
  defining: true,
  // Above the inline rules: KaTeX's displayed math is a .katex inside a .katex-display.
  parseDOM: [
    { tag: "div[data-node=math_block]", preserveWhitespace: "full" },
    rendered("span.katex-display", undefined, 60),
    rendered("span.mwe-math-element", isDisplayed, 60),
  ],
  toDOM: () => ["div", { "data-node": "math_block" }, 0],
};
