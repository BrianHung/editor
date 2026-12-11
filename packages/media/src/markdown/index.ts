import { isSafeMediaSrc } from "@editor-components/media";
import {
  container,
  defineMarkdown,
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

/** A link destination as Markdown writes it: in angle brackets when it has spaces or parentheses. */
const destination = (src: string) => (/[\s()<>]/.test(src) ? `<${src.replace(/[<>]/g, encodeURIComponent)}>` : src);

/** `![alt](src "title")`. */
function imageMarkdown(state: MarkdownSerializerState, { src, alt, title }: Node["attrs"]): string {
  return `![${state.esc(alt ?? "")}](${destination(src)}${title ? ` "${title.replace(/"/g, '\\"')}"` : ""})`;
}

/** A width as written, `320` or `"50%"`, read back as pixels or the percentage. */
const widthOf = (value: string | undefined) => (value === undefined ? null : /%$/.test(value) ? value : Number(value) || null);
/** An alignment other than the default, which is left out. */
const alignOf = (align: string) => (align === "center" ? null : align);
/** An address with no scheme (relative), or one a media block may load. */
const safeSrc = (src: string | undefined, safe: (src: string) => boolean) => (src && (!/^[a-z][a-z\d+.-]*:/i.test(src) || safe(src)) ? src : "");

const imageAttrs = (image: Token) => ({ src: image.attrGet("src") ?? "", alt: image.content || null, title: image.attrGet("title") || null });

/**
 * An image alone in its paragraph is an image block, and a `:::figure` container is one with its
 * width, alignment and caption. Only when the schema has image blocks.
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
        tokens.splice(i, end - i + 1, ...block({ ...imageAttrs(image), width: widthOf(width), align: align ?? "center" }, caption));
      } else if (token?.type === "paragraph_open" && tokens[i + 2]?.type === "paragraph_close") {
        const image = lone(tokens[i + 1]);
        if (image) tokens.splice(i, 3, ...block(imageAttrs(image), []));
      }
    }
  });
};

/**
 * Images, videos and files. An image block is `![alt](src "title")` on its own line, or, with a
 * caption, a width or an alignment, that line in a `:::figure{width="320" align="start"}`
 * container with the caption after it; an image in a line of text is the same syntax there, and an
 * `<img>` reads as one. Videos and files have no Markdown and are containers:
 * `:::video{src="…"}` with the caption as the body, `:::file{src="…" name="…"}`. A block's
 * aspect ratio and an upload in progress are left out.
 */
export const defineMediaMarkdown = () =>
  defineMarkdown({
    nodes: {
      image: (state, node, _parent, _index, serializer) => {
        const { width, align } = node.attrs;
        if (!node.content.size && width === null && align === "center") {
          state.write(imageMarkdown(state, node.attrs));
          state.closeBlock(node);
          return;
        }
        writeContainer(state, serializer, node, "figure", { width, align: alignOf(align) }, (inner) => {
          inner.write(imageMarkdown(inner, node.attrs));
          inner.closeBlock(node);
          if (node.content.size) {
            inner.renderInline(node);
            inner.closeBlock(node);
          }
        });
      },
      image_inline: (state, node) => {
        state.text(imageMarkdown(state, node.attrs), false);
      },
      video: (state, node, _parent, _index, serializer) => {
        const { src, poster, title, width, align } = node.attrs;
        writeContainer(state, serializer, node, "video", { src, poster, title, width, align: alignOf(align) }, (inner) => inner.renderInline(node));
      },
      file: (state, node, _parent, _index, serializer) => {
        const { src, name, size, mimeType } = node.attrs;
        writeContainer(state, serializer, node, "file", { src, name, size, mimeType });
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
            width: widthOf(width),
            align: align ?? "center",
          };
        },
      },
      container_file: {
        node: "file",
        getAttrs: (token) => {
          const { src, name, size, mimeType } = tokenAttrs(token);
          return { src: safeSrc(src, (url) => isSafeMediaSrc(url)), name: name ?? "", size: size ? Number(size) || null : null, mimeType: mimeType ?? null };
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
