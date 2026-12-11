import { parseEmbedURL } from "@editor-components/embed";
import { defineMarkdown, leafContainer, tokenAttrs, writeContainer } from "@editor-components/markdown";

const urlOf = (url: string | undefined) => (url ? (parseEmbedURL(url)?.href ?? "") : "");
const sizeOf = (value: string | undefined) => (value === undefined ? null : /%$/.test(value) ? value : Number(value) || null);

/**
 * Embeds and bookmarks have no Markdown, so each is a container with its link and the caption as its
 * body: `:::embed{url="…" width="640"}`, `:::bookmark{url="…" title="…"}`. An embed's aspect ratio is
 * left out; the link is all a reader needs to see what it was.
 */
export const defineEmbedMarkdown = () =>
  defineMarkdown({
    nodes: {
      embed: (state, node, _parent, _index, serializer) => {
        const { url, width, height, align } = node.attrs;
        writeContainer(state, serializer, node, "embed", { url, width, height, align: align === "center" ? null : align }, (inner) => inner.renderInline(node));
      },
      bookmark: (state, node, _parent, _index, serializer) => {
        const { url, title, description, image, icon } = node.attrs;
        writeContainer(state, serializer, node, "bookmark", { url, title, description, image, icon }, (inner) => inner.renderInline(node));
      },
    },
    tokens: {
      container_embed: {
        block: "embed",
        getAttrs: (token) => {
          const { url, width, height, align } = tokenAttrs(token);
          return { url: urlOf(url), width: sizeOf(width), height: height ? Number(height) || null : null, align: align ?? "center" };
        },
      },
      container_bookmark: {
        block: "bookmark",
        getAttrs: (token) => {
          const { url, title, description, image, icon } = tokenAttrs(token);
          return { url: urlOf(url), title: title ?? null, description: description ?? null, image: image ?? null, icon: icon ?? null };
        },
      },
    },
    plugins: [leafContainer("embed"), leafContainer("bookmark")],
  });
