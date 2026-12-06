import { type MediaAlign, type MediaAttrs, type MediaWidth, mediaAttrs, placementOf, widthOf as parseWidth } from "@editor-components/media";
import type { DOMOutputSpec, NodeSpec, TagParseRule } from "prosemirror-model";

/** Where a block image narrower than its column sits in it: `start`, `center` or `end`. */
export type ImageAlign = MediaAlign;

/** An image block's attributes, as they are in its JSON. */
export interface ImageAttrs extends MediaAttrs {
  /** Where the image is; empty for a block waiting for one. */
  src: string;
  /** Its text alternative. `null` until someone writes one; `""` when it is decorative. */
  alt: string | null;
  title: string | null;
  /** Its width in CSS pixels or as a share of the column (`"100%"` fills it), or `null` for its natural width (never wider than the column). */
  width: MediaWidth;
}

const attr = (dom: HTMLElement, name: string) => dom.getAttribute(name);

/** A width from `width="320"`, `style="width: 320px"` or `style="width: 100%"`; other units are dropped. */
function widthOf(img: HTMLElement): MediaWidth {
  const style = /(?:^|;)\s*width:\s*([\d.]+)(px|%)/.exec(attr(img, "style") ?? "");
  return parseWidth(attr(img, "width") ?? (style ? (style[2] === "%" ? `${style[1]}%` : style[1]!) : null));
}

/** A width in HTML: pixels as `width`, a share of the column as a style. */
const sizeAttrs = (width: MediaWidth): Record<string, string> =>
  width === null ? {} : typeof width === "number" ? { width: String(width) } : { style: `width: ${width}` };

const imgAttrs = (img: HTMLElement) => ({ src: attr(img, "src") ?? "", alt: attr(img, "alt"), title: attr(img, "title") });

/** An `<img>` with no text around it in its block: a picture on its own line, not one in a sentence. */
function standsAlone(img: HTMLElement): boolean {
  if (img.hasAttribute("data-image-inline")) return false;
  let block: HTMLElement | null = img.parentElement;
  while (block && block.nodeName !== "BODY" && getDisplay(block) === "inline") block = block.parentElement;
  return !block?.textContent?.trim();
}

/** Whether an element lays out inline, by its tag: parsed HTML is never laid out. */
const INLINE = new Set(["A", "SPAN", "B", "STRONG", "I", "EM", "U", "S", "SMALL", "SUB", "SUP", "PICTURE", "FONT", "MARK"]);
const getDisplay = (el: HTMLElement) => (INLINE.has(el.nodeName) ? "inline" : "block");

/**
 * An image on its own line, with an optional caption: `<figure><img><figcaption>…</figcaption></figure>`.
 * The caption is the node's inline content, so it takes marks, links and mentions like any line.
 * `src` is empty while the block waits for an image. An `<img>` alone in its paragraph reads as one too.
 */
export const imageBlock: NodeSpec = {
  group: "block",
  content: "inline*",
  marks: "_",
  // The caption stays inside: Backspace at its start never joins it to the block above.
  isolating: true,
  defining: true,
  selectable: true,
  draggable: true,
  attrs: {
    src: { default: "", validate: "string" },
    alt: { default: null, validate: "string|null" },
    title: { default: null, validate: "string|null" },
    ...mediaAttrs,
  },
  parseDOM: [
    {
      tag: "figure",
      getAttrs: (dom) => {
        const img = dom.querySelector("img[src]");
        if (!img) return false;
        return { ...imgAttrs(img as HTMLElement), width: widthOf(img as HTMLElement), ...placementOf(dom) };
      },
      // The caption's words are the content; with no caption, nothing is.
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
    {
      // A paragraph holding only an image is that image, not an empty line and an image.
      tag: "p",
      priority: 60,
      getAttrs: (dom) => {
        const imgs = dom.querySelectorAll("img[src]");
        const img = imgs[0] as HTMLElement | undefined;
        return imgs.length === 1 && img && standsAlone(img) ? { ...imgAttrs(img), width: widthOf(img) } : false;
      },
      contentElement: (dom) => dom.ownerDocument.createElement("figcaption"),
    },
    {
      tag: "img[src]",
      // Above the inline rule, which takes any image this one turns down.
      priority: 60,
      getAttrs: (dom) => (standsAlone(dom) ? { ...imgAttrs(dom), width: widthOf(dom) } : false),
    },
  ] satisfies TagParseRule[],
  toDOM: (node): DOMOutputSpec => {
    const { src, alt, title, width, align } = node.attrs as ImageAttrs;
    return [
      "figure",
      { "data-image-block": "", "data-align": align },
      ["img", { src, ...(alt === null ? {} : { alt }), ...(title ? { title } : {}), ...sizeAttrs(width) }],
      ["figcaption", 0],
    ];
  },
};

/**
 * An image in a line of text, as tall as the text: an atom with `src`, `alt` and `title`. In HTML it
 * is an `<img data-image-inline>`; any `<img>` among words reads back as one.
 */
export const imageInline: NodeSpec = {
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,
  attrs: {
    src: { default: "", validate: "string" },
    alt: { default: null, validate: "string|null" },
    title: { default: null, validate: "string|null" },
  },
  parseDOM: [{ tag: "img[src]", getAttrs: (dom) => imgAttrs(dom) }],
  toDOM: (node) => {
    const { src, alt, title } = node.attrs;
    return ["img", { "data-image-inline": "", src, ...(alt === null ? {} : { alt }), ...(title ? { title } : {}) }];
  },
  leafText: (node) => node.attrs.alt ?? "",
};
