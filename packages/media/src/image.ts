import { nodeSpecs, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { insertMedia, insertImageInline } from "./commands";
import { type Node, Schema } from "prosemirror-model";
import { mediaBlock, isFileURL } from "./blocks";
import type { MediaFileOptions } from "./spec";
import { measureImage } from "./measure";
import { mediaAttrsOf, parseMediaAlign, parseMediaWidth } from "./schema";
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
import { inlineImageAttrsOf, imageNode, imageInlineNode } from "./image-schema";

/** A lone URL that names an image by its extension, or a `data:image` URL. */
const isImageURL = (text: string): boolean => isFileURL(text, "image", ["png", "jpe?g", "gif", "webp", "avif", "svg", "bmp", "ico"]);

/** Whether a link given to an image's picker is one it can show: `http(s)`, or a `data:image` URL. */
function isImageSrc(text: string): boolean {
  if (!URL.canParse(text.trim())) return false;
  const url = new URL(text.trim());
  return url.protocol === "https:" || url.protocol === "http:" || /^data:image\//i.test(text.trim());
}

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

/** An image in the line, in place of the selection. */
image.insertInline = insertImageInline;
