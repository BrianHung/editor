import type { DOMOutputSpec, NodeSpec, TagParseRule } from "prosemirror-model";

/** Where a block image sits in the column: against one side, in the middle, or across the whole width. */
export type ImageAlign = "left" | "center" | "right" | "full";

const ALIGNS: readonly ImageAlign[] = ["left", "center", "right", "full"];

function validateAlign(value: unknown) {
  if (!ALIGNS.includes(value as ImageAlign)) throw new RangeError(`Unknown image alignment: ${String(value)}`);
}

/** An image block's attributes, as they are in its JSON. */
export interface ImageAttrs {
  /** Where the image is; empty for a block waiting for one. */
  src: string;
  /** Its text alternative. `null` until someone writes one; `""` when it is decorative. */
  alt: string | null;
  title: string | null;
  /** Its width in CSS pixels, or `null` for its natural width (never wider than the column). */
  width: number | null;
  align: ImageAlign;
}

const attr = (dom: HTMLElement, name: string) => dom.getAttribute(name);

/** A width from `width="320"` or `style="width: 320px"`; percentages and other units are dropped. */
function widthOf(img: HTMLElement): number | null {
  const raw = attr(img, "width") ?? /(?:^|;)\s*width:\s*([\d.]+)px/.exec(attr(img, "style") ?? "")?.[1] ?? null;
  const width = raw === null ? Number.NaN : Number.parseFloat(raw);
  return Number.isFinite(width) && width > 0 ? Math.round(width) : null;
}

const imgAttrs = (img: HTMLElement) => ({ src: attr(img, "src") ?? "", alt: attr(img, "alt"), title: attr(img, "title") });

/** An `<img>` with no text around it in its block: a picture on its own line, not one in a sentence. */
function standsAlone(img: HTMLElement): boolean {
  if (img.hasAttribute("data-image-inline")) return false;
  let block: HTMLElement | null = img.parentElement;
  while (block && block.nodeName !== "BODY" && getDisplay(block) === "inline") block = block.parentElement;
  return !block || !block.textContent?.trim();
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
    width: { default: null, validate: "number|null" },
    align: { default: "center", validate: validateAlign },
  },
  parseDOM: [
    {
      tag: "figure",
      getAttrs: (dom) => {
        const img = dom.querySelector("img[src]");
        if (!img) return false;
        const align = attr(dom, "data-align") as ImageAlign | null;
        return { ...imgAttrs(img as HTMLElement), width: widthOf(img as HTMLElement), align: align && ALIGNS.includes(align) ? align : "center" };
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
      ["img", { src, ...(alt === null ? {} : { alt }), ...(title ? { title } : {}), ...(width ? { width: String(width) } : {}) }],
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
