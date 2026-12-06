import type { NodeSpec, TagParseRule } from "prosemirror-model";

/** The TeX source of rendered math: KaTeX's annotation, MathML's alt text, or a MediaWiki image's alt. */
function texOf(dom: HTMLElement): string | null {
  return (
    dom.getAttribute("data-latex") ??
    dom.querySelector('annotation[encoding="application/x-tex"]')?.textContent ??
    dom.querySelector("math[alttext]")?.getAttribute("alttext") ??
    dom.querySelector("img[alt]")?.getAttribute("alt") ??
    null
  );
}

/** Wikipedia marks displayed math by its fallback image's class; the element is a span either way. */
const isDisplayed = (dom: HTMLElement) => dom.querySelector(".mwe-math-fallback-image-display") !== null;

/**
 * A rule that reads math from elements matching `tag`, keeping its TeX source as `latex`. The node is
 * an atom, so the rendered markup inside is never parsed as content.
 */
const rule = (tag: string, accept: (dom: HTMLElement) => boolean = () => true, priority?: number): TagParseRule => ({
  tag,
  ...(priority === undefined ? {} : { priority }),
  getAttrs: (dom) => {
    const latex = accept(dom) ? texOf(dom) : null;
    return latex === null ? false : { latex: latex.trim() };
  },
});

/**
 * Math inside a line: an atom whose TeX is its `latex` attribute. In HTML it is a span holding the
 * TeX, so copied text and `getText` read as the source, and pasted KaTeX, MathML and Wikipedia math
 * come back in as their source.
 */
export const mathInline: NodeSpec = {
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  attrs: { latex: { default: "", validate: "string" } },
  parseDOM: [rule("span[data-math-inline]"), rule("span.katex"), rule("span.mwe-math-element", (dom) => !isDisplayed(dom))],
  toDOM: (node) => ["span", { "data-math-inline": "", "data-latex": node.attrs.latex }, node.attrs.latex],
  leafText: (node) => node.attrs.latex,
};

/** Math on its own line, displayed and centered; otherwise as `mathInline`. */
export const mathBlock: NodeSpec = {
  group: "block",
  atom: true,
  selectable: true,
  attrs: { latex: { default: "", validate: "string" } },
  // Above the inline rules: KaTeX's displayed math is a .katex inside a .katex-display.
  parseDOM: [rule("div[data-math-block]"), rule("span.katex-display", undefined, 60), rule("span.mwe-math-element", isDisplayed, 60)],
  toDOM: (node) => ["div", { "data-math-block": "", "data-latex": node.attrs.latex }, node.attrs.latex],
  leafText: (node) => node.attrs.latex,
};
