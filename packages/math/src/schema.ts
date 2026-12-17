import { isDOMElement } from "@editor-components/core/internal";
import { Fragment, type NodeSpec, type Schema, type TagParseRule } from "prosemirror-model";

/** The TeX source of rendered math: KaTeX's annotation, MathML's alt text, or a MediaWiki image's alt. */
export function texOf(dom: Element): string | null {
  return (
    dom.querySelector('annotation[encoding="application/x-tex"]')?.textContent ??
    (dom.matches("math[alttext]") ? dom : dom.querySelector("math[alttext]"))?.getAttribute("alttext") ??
    dom.querySelector("img[alt]")?.getAttribute("alt") ??
    null
  );
}

/** Wikipedia marks displayed math by its fallback image's class; the element is a span either way. */
export const isDisplayed = (dom: Element) => dom.querySelector(".mwe-math-fallback-image-display") !== null;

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

/** Math inside a line, its TeX source the node's text: a `code` atom, rendered in HTML as a span holding the source. */
export const mathInlineSpec: NodeSpec = {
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
    rendered("math[alttext]", (dom) => !isBlockMath(dom)),
  ],
  toDOM: () => ["span", { "data-node": "math_inline" }, 0],
};

/** Math on its own line, displayed and centered; otherwise as `mathInlineSpec`. Its source can span lines. */
export const mathBlockSpec: NodeSpec = {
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
    rendered("math[alttext]", isBlockMath, 60),
  ],
  toDOM: () => ["div", { "data-node": "math_block" }, 0],
};
