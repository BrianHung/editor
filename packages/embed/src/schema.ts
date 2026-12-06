import { type MediaAlign, type MediaAttrs, type MediaWidth, mediaAttrs, placementOf, widthOf } from "@editor-components/media";
import type { DOMOutputSpec, NodeSpec } from "prosemirror-model";
import { builtinProviders, EMBED_REFERRER_POLICY, isSafeEmbedSrc, parseEmbedURL, resolveEmbed } from "./providers";

/** Where an embed narrower than its column sits in it: `start`, `center` or `end`. */
export type EmbedAlign = MediaAlign;

/** An embed's attributes, as they are in its JSON. */
export interface EmbedAttrs extends MediaAttrs {
  /** The link as given: what the embed shows, and what it is resolved from again when drawn. Empty while it waits for one. */
  url: string;
  /** The address the frame loads, as its provider made it from `url`. Empty when no provider takes it. */
  src: string;
  /** The provider that took the link (`"youtube"`), or null. */
  provider: string | null;
  /** Its width in CSS pixels or as a share of the column (`"100%"`), or null for the column's width. */
  width: MediaWidth;
  /** Its height in CSS pixels, for a frame without an aspect ratio; null for its provider's. */
  height: number | null;
  /** Width over height, for a frame that keeps its shape (a video); null for one with a height. */
  aspect: number | null;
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

const num = (value: string | null): number | null => {
  const n = value === null ? Number.NaN : Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
/** A width: a share of the column as it is (`"100%"`), else pixels. */
const widthAttr = (value: string | null): MediaWidth => (value?.trim().endsWith("%") ? widthOf(value) : num(value));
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
    src: { default: "", validate: "string" },
    provider: { default: null, validate: "string|null" },
    ...mediaAttrs,
    height: { default: null, validate: "number|null" },
    aspect: { default: null, validate: "number|null" },
  },
  parseDOM: [
    {
      tag: "figure[data-embed]",
      getAttrs: (dom) => {
        const frame = dom.querySelector("iframe");
        const url = parseEmbedURL(dom.getAttribute("data-url") ?? "")?.href ?? safe(frame?.getAttribute("src") ?? null) ?? "";
        // The stored frame is never trusted: it is what a provider makes of the link, here and again in the plugin.
        const resolved = htmlFrame(url);
        return {
          url,
          src: resolved?.src ?? "",
          provider: resolved?.provider.name ?? null,
          width: widthAttr(dom.getAttribute("data-width")),
          height: num(dom.getAttribute("data-height")),
          aspect: num(dom.getAttribute("data-aspect")),
          ...placementOf(dom),
        };
      },
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
    {
      tag: "iframe[src]",
      getAttrs: (dom) => {
        const src = safe(dom.getAttribute("src"));
        return src ? { url: src, src, width: widthAttr(dom.getAttribute("width")), height: num(dom.getAttribute("height")) } : false;
      },
    },
  ],
  toDOM: (node): DOMOutputSpec => {
    const { url, provider, width, height, aspect, align } = node.attrs as EmbedAttrs;
    const figure: Record<string, string> = { "data-embed": "", "data-url": url, "data-align": align };
    if (provider) figure["data-provider"] = provider;
    if (width) figure["data-width"] = String(width);
    if (height) figure["data-height"] = String(height);
    if (aspect) figure["data-aspect"] = String(aspect);
    // Only what a built-in provider makes of the link is framed; a custom provider's frame needs its view.
    const resolved = htmlFrame(url);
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
