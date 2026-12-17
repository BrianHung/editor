import { attrsReader, type Command, nodeSpecs, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { insertMedia } from "./commands";
import { type AttributeSpec, type DOMOutputSpec, type Node, type NodeSpec, Schema, type TagParseRule } from "prosemirror-model";

import { mediaBlock, isFileURL, isSafeMediaSrc } from "./blocks";
import type { MediaFileOptions } from "./spec";
import { measureImage } from "./measure";
import {
  htmlSize,
  type MediaAttrs,
  type MediaWidth,
  mediaAttrs,
  mediaAttrsOf,
  mediaFigureAttrs,
  parseMediaAlign,
  parseMediaFigure,
  parseMediaWidth,
  parseUpload,
  uploadAttrs,
  uploadDOMAttrs,
} from "./schema";
import {
  container,
  htmlElement,
  type MarkdownItPlugin,
  type MarkdownSerializerState,
  markdownRules,
  type StateCore,
  type Token,
  tokenAttrs,
  writeContainer,
} from "@editor-components/markdown/rules";
import { alignOf } from "./markdown";

const inlineImageAttrs = {
  src: { default: "", validate: "string" },
  alt: { default: null, validate: "string|null" },
  title: { default: null, validate: "string|null" },
} as const satisfies Record<string, AttributeSpec>;

const imageAttrs = { ...inlineImageAttrs, ...mediaAttrs, ...uploadAttrs } as const satisfies Record<string, AttributeSpec>;

/** The attributes an inline image has, and an image block with them: its source, alternative and title. */
export const inlineImageAttrsOf = attrsReader(inlineImageAttrs);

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
export const imageAttrsOf: (node: Node) => ImageAttrs = attrsReader(imageAttrs);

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
  return parseMediaWidth(attr(img, "width") ?? (style?.[1] ? (style[2] === "%" ? `${style[1]}%` : style[1]) : null));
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
  attrs: imageAttrs,
  parseDOM: [
    {
      tag: "figure",
      getAttrs: (dom) => {
        // A picture, or one still uploading, which has none yet.
        const img = dom.querySelector<HTMLElement>(dom.hasAttribute("data-upload") ? "img" : "img[src]");
        // Another block's figure with a picture in it, a bookmark's, is that block's.
        if (!img || (dom.hasAttribute("data-node") && dom.getAttribute("data-node") !== "image")) return false;
        const figure = parseMediaFigure(dom);
        return { ...loneImgAttrs(img), ...figure, aspectRatio: figure.aspectRatio ?? ratioOf(img), ...parseUpload(dom) };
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
    return ["figure", { "data-node": "image", ...mediaFigureAttrs(attrs), ...uploadDOMAttrs(node) }, ["img", img], ["figcaption", 0]];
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
  attrs: inlineImageAttrs,
  parseDOM: [{ tag: "img[src]", getAttrs: (dom) => imgAttrs(dom) }],
  toDOM: (node) => {
    const { src, alt, title } = inlineImageAttrsOf(node);
    return [
      "img",
      { "data-node": "image_inline", ...(isSafeMediaSrc(src, "image") ? { src } : {}), ...(alt === null ? {} : { alt }), ...(title ? { title } : {}) },
    ];
  },
  leafText: (node) => inlineImageAttrsOf(node).alt ?? "",
};

/**
 * Images: `image`, on its own line with an optional caption, and `image_inline`, in a line,
 * uploaded as they are pasted or dropped.
 */
export function image({ upload, accept = (file) => file.type.startsWith("image/"), naturalWidth }: MediaFileOptions = {}) {
  return union(
    nodeSpecs.of({ image: imageNode, image_inline: imageInlineNode }),
    // On a page, past the text column: `layout` `wide` or `full`, as code blocks and columns have.
    blockWidth({ type: "image" }),
    mediaBlock({
      name: "image",
      upload,
      accept,
      naturalWidth,
      measure: measureImage,
      link: (url) => (isImageSrc(url) ? { src: url.trim() } : null),
      fileURL: isImageURL,
    }),
    blockType.of({
      id: "image",
      title: "Image",
      description: "Upload or embed with a link.",
      group: "media",
      keywords: ["picture", "photo", "img", "figure"],
      icon: "image",
      node: "image",
      insert: insertMedia("image"),
    }),
    image.markdown,
  );
}

/** An image in the line, in place of the selection. */
export const insertImageInline =
  (attrs: { src: string; alt?: string | null | undefined; title?: string | null | undefined }): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.image_inline;
    const { $from, $to } = state.selection;
    if (!type || !$from.sameParent($to) || !$from.parent.inlineContent || !$from.parent.canReplaceWith($from.index(), $to.index(), type)) return false;
    dispatch?.(state.tr.replaceSelectionWith(type.create(attrs)).scrollIntoView());
    return true;
  };

/** A link destination as Markdown writes it: in angle brackets when it has spaces or parentheses. */
const destination = (src: string) => (/[\s()<>]/.test(src) ? `<${src.replace(/[<>]/g, encodeURIComponent)}>` : src);

/** `![alt](src "title")`. */
function imageSyntax(state: MarkdownSerializerState, node: Node): string {
  const { src, alt, title } = inlineImageAttrsOf(node);
  return `![${state.esc(alt ?? "")}](${destination(src)}${title ? ` "${title.replace(/[\\"]/g, "\\$&")}"` : ""})`;
}

/** Whether an image block is written as a figure: it has a caption, a width or an alignment. */
const isFigure = (node: Node) => {
  const { width, align } = mediaAttrsOf(node);
  return node.content.size > 0 || width !== null || align !== "center";
};

// The alt is the label's text, its escapes read (`content` is its source).
const tokenImageAttrs = (image: Token) => ({
  src: image.attrGet("src") ?? "",
  alt: image.children?.map((child) => child.content).join("") || null,
  title: image.attrGet("title") || null,
});

/**
 * An image alone in its paragraph is an image block, but for a task item's line, and a `:::figure`
 * container is one with its width, alignment and caption. Only when the schema has image blocks.
 */
const imageBlocks: MarkdownItPlugin = (md) => {
  md.core.ruler.push("image_blocks", (state: StateCore) => {
    const schema: unknown = state.env?.schema;
    if (!(schema instanceof Schema) || !schema.nodes.image) return;
    const { tokens } = state;
    const block = (attrs: Record<string, unknown>, caption: Token[]) => {
      const open = new state.Token("image_block_open", "figure", 1);
      open.meta = attrs;
      const inline = new state.Token("inline", "", 0);
      inline.children = caption;
      return [open, inline, new state.Token("image_block_close", "figure", -1)];
    };
    const lone = (inline: Token | undefined) => {
      const children = inline?.children?.filter((t) => !(t.type === "text" && !t.content.trim())) ?? [];
      const [only] = children;
      return children.length === 1 && only?.type === "image" ? only : null;
    };
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token?.type === "container_figure_open") {
        let end = i + 1;
        const closes = (t: Token | undefined) => t?.type === "container_figure_close" && t.level === token.level;
        while (end < tokens.length && !closes(tokens[end])) end++;
        const inlines = tokens.slice(i + 1, end).filter((t) => t.type === "inline");
        const image = lone(inlines[0]);
        if (!image) continue;
        const { width, align } = tokenAttrs(token);
        const caption = inlines.slice(1).flatMap((t, k) => [...(k ? [new state.Token("softbreak", "br", 0)] : []), ...(t.children ?? [])]);
        tokens.splice(
          i,
          end - i + 1,
          ...block({ ...tokenImageAttrs(image), width: parseMediaWidth(width ?? null), align: parseMediaAlign(align ?? null) }, caption),
        );
      } else if (token?.type === "paragraph_open" && tokens[i + 2]?.type === "paragraph_close" && !tokens[i - 1]?.attrGet("task")) {
        // A task's line (`- [ ] ![](a.png)`) stays a line: a to-do is one.
        const image = lone(tokens[i + 1]);
        if (image) tokens.splice(i, 3, ...block(tokenImageAttrs(image), []));
      }
    }
  });
};

/**
 * Images as `![alt](src "title")`, in a `:::figure` container with their caption, width or
 * alignment. An image alone in its paragraph reads as an image block.
 */
image.markdown = markdownRules.of({
  containers: { image: isFigure },
  nodes: {
    image: (state, node) => {
      const { width, align } = mediaAttrsOf(node);
      if (!isFigure(node)) {
        state.write(imageSyntax(state, node));
        state.closeBlock(node);
        return;
      }
      writeContainer(state, node, "figure", { width, align: alignOf(align) }, (inner) => {
        inner.write(imageSyntax(inner, node));
        inner.closeBlock(node);
        if (node.content.size) {
          inner.renderInline(node);
          inner.closeBlock(node);
        }
      });
    },
    image_inline: (state, node) => {
      state.text(imageSyntax(state, node), false);
    },
  },
  tokens: {
    image_block: { block: "image", getAttrs: (token) => token.meta },
    image: { node: "image_inline", getAttrs: tokenImageAttrs },
    html_img: {
      node: "image_inline",
      getAttrs: (token) => ({ src: token.attrGet("src") ?? "", alt: token.attrGet("alt"), title: token.attrGet("title") }),
    },
  },
  plugins: [container("figure"), imageBlocks, htmlElement("html_img", (tag, attrs) => tag === "img" && !!attrs.src)],
});
