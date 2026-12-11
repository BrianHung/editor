import { defineNodes, union } from "@editor-components/core";
import { blockTypes } from "@editor-components/extensions/block-types";
import { defineBlockWidth } from "@editor-components/extensions/block-width";
import { insertMedia } from "./commands";
import type { DOMOutputSpec, Node, NodeSpec, TagParseRule } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { defineMediaBlock, isFileURL, isSafeMediaSrc, type MediaFileOptions } from "./blocks";
import { measureImage } from "./measure";
import {
  htmlSize,
  type MediaAttrs,
  type MediaWidth,
  mediaAttrs,
  mediaAttrsOf,
  mediaFigureAttrs,
  optionalTextAttr,
  parseMediaFigure,
  parseWidth,
  textAttr,
  uploadAttrs,
} from "./schema";

/** An image's attributes, as they are in its JSON. */
export interface ImageAttrs extends MediaAttrs {
  /** Where the image is; empty for a block waiting for one. */
  src: string;
  /** Its text alternative. `null` until someone writes one; `""` when it is decorative. */
  alt: string | null;
  title: string | null;
  /** Its width in CSS pixels or as a share of the column (`"100%"` fills it), or `null` for its natural width (never wider than the column). */
  width: MediaWidth;
  /** The id of the upload filling it in, while one is under way. */
  upload: string | null;
}

/** An image block's attributes, typed. */
export const imageAttrsOf = (node: Node): ImageAttrs => ({
  ...mediaAttrsOf(node),
  src: textAttr(node, "src"),
  alt: optionalTextAttr(node, "alt"),
  title: optionalTextAttr(node, "title"),
  upload: optionalTextAttr(node, "upload"),
});

/** A lone URL that names an image by its extension, or a `data:image` URL. */
const isImageURL = (text: string): boolean => isFileURL(text, "image", ["png", "jpe?g", "gif", "webp", "avif", "svg", "bmp", "ico"]);

/** Whether a link given to an image's picker is one it can show: `http(s)`, or a `data:image` URL. */
function isImageSrc(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:" || url.protocol === "http:" || /^data:image\//i.test(text.trim());
  } catch {
    return false;
  }
}

const attr = (dom: HTMLElement, name: string) => dom.getAttribute(name);

const safe = (src: string | null) => (src && isSafeMediaSrc(src, "image") ? src.trim() : "");

/** A width from `width="320"`, `style="width: 320px"` or `style="width: 100%"`; other units are dropped. */
function widthOf(img: HTMLElement): MediaWidth {
  const style = /(?:^|;)\s*width:\s*([\d.]+)(px|%)/.exec(attr(img, "style") ?? "");
  return parseWidth(attr(img, "width") ?? (style?.[1] ? (style[2] === "%" ? `${style[1]}%` : style[1]) : null));
}

/** An image's shape from its `width` and `height`, when it has both. */
function ratioOf(img: HTMLElement): number | null {
  const width = Number.parseFloat(attr(img, "width") ?? "");
  const height = Number.parseFloat(attr(img, "height") ?? "");
  return width > 0 && height > 0 ? Math.round((width / height) * 10000) / 10000 : null;
}

const imgAttrs = (img: HTMLElement) => ({ src: safe(attr(img, "src")), alt: attr(img, "alt"), title: attr(img, "title") });
const loneImgAttrs = (img: HTMLElement) => ({ ...imgAttrs(img), width: widthOf(img), aspectRatio: ratioOf(img) });

/** Whether an element lays out inline, by its tag: parsed HTML is never laid out. */
const INLINE = new Set(["A", "SPAN", "B", "STRONG", "I", "EM", "U", "S", "SMALL", "SUB", "SUP", "PICTURE", "FONT", "MARK"]);

/** An `<img>` with no text around it in its block: a picture on its own line, not one in a sentence. */
function standsAlone(img: HTMLElement): boolean {
  if (img.getAttribute("data-node") === "image_inline") return false;
  let block: HTMLElement | null = img.parentElement;
  while (block && block.nodeName !== "BODY" && INLINE.has(block.nodeName)) block = block.parentElement;
  return !block?.textContent?.trim();
}

/**
 * An image on its own line, with an optional caption: `<figure data-node="image"><img><figcaption>…</figcaption></figure>`.
 * The caption is the node's inline content, so it takes marks, links and mentions like any line.
 * `src` is empty while the block waits for an image. An `<img>` alone in its paragraph reads as one too.
 */
export const imageNode: NodeSpec = {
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
    ...uploadAttrs,
  },
  parseDOM: [
    {
      tag: "figure",
      getAttrs: (dom) => {
        const img = dom.querySelector<HTMLElement>("img[src]");
        if (!img) return false;
        const figure = parseMediaFigure(dom);
        return { ...loneImgAttrs(img), ...figure, aspectRatio: figure.aspectRatio ?? ratioOf(img) };
      },
      // The caption's words are the content; with no caption, nothing is.
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
    {
      // A paragraph holding only an image is that image, not an empty line and an image.
      tag: "p",
      priority: 60,
      getAttrs: (dom) => {
        const imgs = dom.querySelectorAll<HTMLElement>("img[src]");
        const img = imgs[0];
        return imgs.length === 1 && img && standsAlone(img) ? loneImgAttrs(img) : false;
      },
      contentElement: (dom) => dom.ownerDocument.createElement("figcaption"),
    },
    {
      tag: "img[src]",
      // Above the inline rule, which takes any image this one turns down.
      priority: 60,
      getAttrs: (dom) => (standsAlone(dom) ? loneImgAttrs(dom) : false),
    },
  ] satisfies TagParseRule[],
  toDOM: (node): DOMOutputSpec => {
    const attrs = imageAttrsOf(node);
    const { src, alt, title, width, aspectRatio } = attrs;
    const img = {
      ...(isSafeMediaSrc(src, "image") ? { src } : {}),
      ...(alt === null ? {} : { alt }),
      ...(title ? { title } : {}),
      ...htmlSize(width, aspectRatio),
    };
    return ["figure", { "data-node": "image", ...mediaFigureAttrs(attrs) }, ["img", img], ["figcaption", 0]];
  },
};

/**
 * An image in a line of text, as tall as the text: an atom with `src`, `alt` and `title`. In HTML it
 * is an `<img data-node="image_inline">`; any `<img>` among words reads back as one.
 */
export const imageInlineNode: NodeSpec = {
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
    return [
      "img",
      { "data-node": "image_inline", ...(isSafeMediaSrc(src, "image") ? { src } : {}), ...(alt === null ? {} : { alt }), ...(title ? { title } : {}) },
    ];
  },
  leafText: (node) => node.attrs.alt ?? "",
};

/**
 * Images: `image`, on its own line with an optional caption, and `image_inline`, in a line of text.
 * Pasting or dropping image files uploads them (`upload`, else the app's `defineMediaUpload`, else
 * `data:` URLs) and puts each in as a block at once, which shows the file while it uploads; an
 * image's address pasted on an empty line becomes the image. Arrows select an image whole, Enter in
 * its caption starts the next line, ⌘⌥M goes to and from the caption, as for every media block.
 *
 * The nodes render as plain `<figure>` and `<img>`. For resizing, the upload and the caption's
 * placeholder, add `defineImageViews()` from `@editor-components/media/react`.
 */
export function defineImage({ upload, accept = (file) => file.type.startsWith("image/"), naturalWidth }: MediaFileOptions = {}) {
  return union(
    defineNodes({ image: imageNode, image_inline: imageInlineNode }),
    // On a page, past the text column: `layout` `wide` or `full`, as tables and code blocks have.
    defineBlockWidth({ type: "image" }),
    defineMediaBlock({
      name: "image",
      upload,
      accept,
      naturalWidth,
      measure: measureImage,
      link: (url) => (isImageSrc(url) ? { src: url.trim() } : null),
      fileURL: isImageURL,
    }),
    blockTypes.of({
      id: "image",
      title: "Image",
      description: "Upload or embed with a link.",
      group: "media",
      keywords: ["picture", "photo", "img", "figure"],
      icon: "image",
      node: "image",
      insert: insertMedia("image"),
    }),
  );
}

/** An image in the line, in place of the selection. */
export const insertImageInline =
  (attrs: { src: string; alt?: string | null; title?: string | null }): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.image_inline;
    const { $from, $to } = state.selection;
    if (!type || !$from.sameParent($to) || !$from.parent.inlineContent || !$from.parent.canReplaceWith($from.index(), $to.index(), type)) return false;
    dispatch?.(state.tr.replaceSelectionWith(type.create(attrs)).scrollIntoView());
    return true;
  };
