import { type MediaAttrs, type MediaWidth, mediaAttrs, mediaFigureAttrs, parseMediaFigure, parseSize, parseWidth } from "@editor-components/media";
import type { DOMOutputSpec, NodeSpec } from "prosemirror-model";
import { builtinProviders, EMBED_REFERRER_POLICY, isSafeEmbedSrc, parseEmbedURL, resolveEmbed } from "./providers";

/**
 * An embed's attributes, as they are in its JSON: the link, and its box. What the frame loads, and
 * under which sandbox, is never stored: it is what a provider makes of the link each time it is drawn.
 */
export interface EmbedAttrs extends MediaAttrs {
  /** The link as given. Empty while it waits for one. */
  url: string;
  /** Its width in CSS pixels or as a share of the column (`"100%"`), or null for the column's width. */
  width: MediaWidth;
  /** Its height in CSS pixels, for a frame without an aspect ratio; null for its provider's. */
  height: number | null;
  /** Width over height, for a frame that keeps its shape (a video), from its provider; null for one with a height. */
  aspectRatio: number | null;
}

/** A link shown as a card: its page's title, description, picture and icon, when they are known. */
export interface BookmarkAttrs {
  url: string;
  title: string | null;
  description: string | null;
  /** The page's picture (`og:image`), as an `https:` address. */
  image: string | null;
  /** The site's icon. */
  icon: string | null;
}

const safe = (value: string | null): string | null => (value && isSafeEmbedSrc(value) ? value : null);

/**
 * The sandbox an embed's frame has in HTML: its provider's, without `allow-same-origin`, since the
 * origin saved HTML is shown on isn't known. A view replaces it with its provider's.
 */
export const htmlSandbox = (sandbox: readonly string[]): string => sandbox.filter((token) => token !== "allow-same-origin").join(" ");

/** The frame a link gets in plain HTML: what a built-in provider makes of it, never a stored address. */
const htmlFrame = (url: string) => resolveEmbed(url, builtinProviders);

/**
 * A page from another site in a frame, with an optional caption: `<figure data-embed><iframe>
 * <figcaption>…</figcaption></figure>`. The caption is the node's inline content. A bare `https:`
 * `<iframe>` reads as one too; the editor keeps its frame only when a provider takes its address.
 */
export const embed: NodeSpec = {
  group: "block",
  content: "inline*",
  marks: "_",
  // The caption stays inside: Backspace at its start never joins it to the block above.
  isolating: true,
  defining: true,
  selectable: true,
  draggable: true,
  attrs: {
    url: { default: "", validate: "string" },
    ...mediaAttrs,
    height: { default: null, validate: "number|null" },
  },
  parseDOM: [
    {
      tag: "figure[data-embed]",
      getAttrs: (dom) => {
        const frame = dom.querySelector("iframe");
        return {
          // The stored frame is never trusted: only its address is kept, as the link.
          url: parseEmbedURL(dom.getAttribute("data-url") ?? "")?.href ?? safe(frame?.getAttribute("src") ?? null) ?? "",
          width: parseWidth(dom.getAttribute("data-width")),
          height: parseSize(dom.getAttribute("data-height")),
          ...parseMediaFigure(dom),
        };
      },
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
    {
      tag: "iframe[src]",
      getAttrs: (dom) => {
        const url = safe(dom.getAttribute("src"));
        return url ? { url, width: parseWidth(dom.getAttribute("width")), height: parseSize(dom.getAttribute("height")) } : false;
      },
    },
  ],
  toDOM: (node): DOMOutputSpec => {
    const { url, width, height } = node.attrs as EmbedAttrs;
    // Only what a built-in provider makes of the link is framed; a custom provider's frame needs its view.
    const resolved = htmlFrame(url);
    const figure: Record<string, string> = { "data-embed": "", "data-url": url, ...mediaFigureAttrs(node.attrs as EmbedAttrs) };
    if (resolved) figure["data-provider"] = resolved.provider.name;
    if (width) figure["data-width"] = String(width);
    if (height) figure["data-height"] = String(height);
    const frame: DOMOutputSpec | null = resolved
      ? [
          "iframe",
          {
            src: resolved.src,
            sandbox: htmlSandbox(resolved.provider.sandbox),
            referrerpolicy: EMBED_REFERRER_POLICY,
            loading: "lazy",
            title: resolved.provider.title,
          },
        ]
      : null;
    return frame ? ["figure", figure, frame, ["figcaption", 0]] : ["figure", figure, ["figcaption", 0]];
  },
};

/**
 * A link as a card, with an optional caption: `<figure data-bookmark><a href>…</a><figcaption>`.
 * The card's title, description, picture and icon come from your `fetchBookmark`; until they do,
 * or without one, it shows the link.
 */
export const bookmark: NodeSpec = {
  group: "block",
  content: "inline*",
  marks: "_",
  isolating: true,
  defining: true,
  selectable: true,
  draggable: true,
  attrs: {
    url: { default: "", validate: "string" },
    title: { default: null, validate: "string|null" },
    description: { default: null, validate: "string|null" },
    image: { default: null, validate: "string|null" },
    icon: { default: null, validate: "string|null" },
  },
  parseDOM: [
    {
      tag: "figure[data-bookmark]",
      getAttrs: (dom) => {
        const link = dom.querySelector("a[href]");
        const url = parseEmbedURL(link?.getAttribute("href") ?? dom.getAttribute("data-url") ?? "")?.href;
        if (!url) return false;
        const text = (slot: string) => dom.querySelector(`[data-slot=${slot}]`)?.textContent?.trim() || null;
        return {
          url,
          title: text("bookmark-title"),
          description: text("bookmark-description"),
          image: safe(dom.querySelector("[data-slot=bookmark-image]")?.getAttribute("src") ?? null),
          icon: safe(dom.querySelector("[data-slot=bookmark-icon]")?.getAttribute("src") ?? null),
        };
      },
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
  ],
  toDOM: (node): DOMOutputSpec => {
    const { url, title, description, image, icon } = node.attrs as BookmarkAttrs;
    const href = parseEmbedURL(url)?.href ?? null;
    const card: DOMOutputSpec[] = [["span", { "data-slot": "bookmark-title" }, title ?? url]];
    if (description) card.push(["span", { "data-slot": "bookmark-description" }, description]);
    if (icon && isSafeEmbedSrc(icon)) card.push(["img", { "data-slot": "bookmark-icon", src: icon, alt: "" }]);
    if (image && isSafeEmbedSrc(image)) card.push(["img", { "data-slot": "bookmark-image", src: image, alt: "" }]);
    return ["figure", { "data-bookmark": "", "data-url": url }, ["a", { href, rel: "noopener noreferrer", target: "_blank" }, ...card], ["figcaption", 0]];
  },
};
