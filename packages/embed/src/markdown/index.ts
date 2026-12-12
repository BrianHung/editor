import { parseEmbedURL } from "@editor-components/embed";
import { bookmarkPicture } from "#internal";
import { defineMarkdown, leafContainer, tokenAttrs, writeContainer } from "@editor-components/markdown";
import { parseAlign, parseSize, parseWidth } from "@editor-components/media";

/** A link as every path into an embed takes it (`parseEmbedURL`), or "" for none or an unsafe one. */
const urlOf = (url: string | undefined) => (url ? (parseEmbedURL(url)?.href ?? "") : "");

/** Embeds and bookmarks as containers with their link and their caption: `:::embed{url="…"}`. */
export const defineEmbedMarkdown = () =>
  defineMarkdown({
    containers: { embed: true, bookmark: true },
    nodes: {
      embed: (state, node) => {
        const { url, width, height, align } = node.attrs;
        writeContainer(state, node, "embed", { url, width, height, align: align === "center" ? null : align }, (inner) => inner.renderInline(node));
      },
      bookmark: (state, node) => {
        const { url, title, description, image, icon } = node.attrs;
        writeContainer(state, node, "bookmark", { url, title, description, image, icon }, (inner) => inner.renderInline(node));
      },
    },
    tokens: {
      container_embed: {
        block: "embed",
        getAttrs: (token) => {
          const { url, width, height, align } = tokenAttrs(token);
          return { url: urlOf(url), width: parseWidth(width ?? null), height: parseSize(height ?? null), align: parseAlign(align ?? null) };
        },
      },
      container_bookmark: {
        block: "bookmark",
        getAttrs: (token) => {
          const { url, title, description, image, icon } = tokenAttrs(token);
          const page = urlOf(url);
          return { url: page, title: title ?? null, description: description ?? null, image: bookmarkPicture(image, page), icon: bookmarkPicture(icon, page) };
        },
      },
    },
    plugins: [leafContainer("embed"), leafContainer("bookmark")],
  });
