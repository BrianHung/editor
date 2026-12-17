import { isSafeMediaSrc, mediaAttrsOf, parseMediaAlign, parseMediaWidth } from "@editor-components/media";
import {
  container,
  markdownRules,
  htmlElement,
  leafContainer,
  type MarkdownItPlugin,
  type MarkdownSerializerState,
  type StateCore,
  type Token,
  tokenAttrs,
  writeContainer,
} from "@editor-components/markdown";
import { type Node, Schema } from "prosemirror-model";
import { fileAttrsOf, inlineImageAttrsOf, videoAttrsOf } from "#internal";

/** A link destination as Markdown writes it: in angle brackets when it has spaces or parentheses. */
const destination = (src: string) => (/[\s()<>]/.test(src) ? `<${src.replace(/[<>]/g, encodeURIComponent)}>` : src);

/** `![alt](src "title")`. */
function imageMarkdown(state: MarkdownSerializerState, node: Node): string {
  const { src, alt, title } = inlineImageAttrsOf(node);
  return `![${state.esc(alt ?? "")}](${destination(src)}${title ? ` "${title.replace(/[\\"]/g, "\\$&")}"` : ""})`;
}

/** Whether an image block is written as a figure: it has a caption, a width or an alignment. */
const isFigure = (node: Node) => {
  const { width, align } = mediaAttrsOf(node);
  return node.content.size > 0 || width !== null || align !== "center";
};

/** An alignment other than the default, which is left out. */
const alignOf = (align: string) => (align === "center" ? null : align);
/** An address with no scheme (relative), or one a media block may load. */
const safeSrc = (src: string | undefined, safe: (src: string) => boolean) => (src && (!/^[a-z][a-z\d+.-]*:/i.test(src) || safe(src)) ? src : "");

// The alt is the label's text, its escapes read (`content` is its source).
const imageAttrs = (image: Token) => ({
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
          ...block({ ...imageAttrs(image), width: parseMediaWidth(width ?? null), align: parseMediaAlign(align ?? null) }, caption),
        );
      } else if (token?.type === "paragraph_open" && tokens[i + 2]?.type === "paragraph_close" && !tokens[i - 1]?.attrGet("task")) {
        // A task's line (`- [ ] ![](a.png)`) stays a line: a to-do is one.
        const image = lone(tokens[i + 1]);
        if (image) tokens.splice(i, 3, ...block(imageAttrs(image), []));
      }
    }
  });
};

/**
 * Images, videos and files in Markdown: an image as `![alt](src "title")`, in a `:::figure` with
 * its caption, width or alignment, and videos and files as `:::video` and `:::file`.
 */
export const defineMediaMarkdown = () =>
  markdownRules.of({
    containers: { image: isFigure, video: true, file: true },
    nodes: {
      image: (state, node) => {
        const { width, align } = mediaAttrsOf(node);
        if (!isFigure(node)) {
          state.write(imageMarkdown(state, node));
          state.closeBlock(node);
          return;
        }
        writeContainer(state, node, "figure", { width, align: alignOf(align) }, (inner) => {
          inner.write(imageMarkdown(inner, node));
          inner.closeBlock(node);
          if (node.content.size) {
            inner.renderInline(node);
            inner.closeBlock(node);
          }
        });
      },
      image_inline: (state, node) => {
        state.text(imageMarkdown(state, node), false);
      },
      video: (state, node) => {
        const { src, poster, title, width, align } = videoAttrsOf(node);
        writeContainer(state, node, "video", { src, poster, title, width, align: alignOf(align) }, (inner) => inner.renderInline(node));
      },
      file: (state, node) => {
        const { src, name, size, mimeType } = fileAttrsOf(node);
        writeContainer(state, node, "file", { src, name, size, mimeType });
      },
    },
    tokens: {
      image_block: { block: "image", getAttrs: (token) => token.meta },
      image: { node: "image_inline", getAttrs: imageAttrs },
      html_img: {
        node: "image_inline",
        getAttrs: (token) => ({ src: token.attrGet("src") ?? "", alt: token.attrGet("alt"), title: token.attrGet("title") }),
      },
      container_video: {
        block: "video",
        getAttrs: (token) => {
          const { src, poster, title, width, align } = tokenAttrs(token);
          const video = (url: string) => isSafeMediaSrc(url, "video");
          return {
            src: safeSrc(src, video),
            poster: safeSrc(poster, (url) => isSafeMediaSrc(url, "image")) || null,
            title: title ?? null,
            width: parseMediaWidth(width ?? null),
            align: parseMediaAlign(align ?? null),
          };
        },
      },
      container_file: {
        node: "file",
        getAttrs: (token) => {
          const { src, name, size, mimeType } = tokenAttrs(token);
          return {
            src: safeSrc(src, (url) => isSafeMediaSrc(url)),
            name: name ?? "",
            size: size && Number.isFinite(Number(size)) ? Number(size) : null,
            mimeType: mimeType ?? null,
          };
        },
      },
    },
    plugins: [
      container("figure"),
      imageBlocks,
      leafContainer("video"),
      leafContainer("file", { caption: false }),
      htmlElement("html_img", (tag, attrs) => tag === "img" && !!attrs.src),
    ],
  });
