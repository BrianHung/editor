import {
  type MediaAttrs,
  type MediaWidth,
  mediaAttrs,
  mediaAttrsOf,
  mediaFigureAttrs,
  parseMediaFigure,
  parseSize,
  parseWidth,
} from "@editor-components/media";
import type { DOMOutputSpec, Node, NodeSpec, Schema } from "prosemirror-model";
import { EMBED_REFERRER_POLICY, type EmbedProvider, frameSandbox, isSafeEmbedSrc, parseEmbedURL, resolveEmbed } from "./providers";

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

declare module "@editor-components/media" {
  /** Embeds and bookmarks are media blocks: `insertMedia("embed", attrs)` takes an embed's. */
  interface MediaBlockAttrs {
    embed: EmbedAttrs;
    bookmark: BookmarkAttrs;
  }
}

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** An embed's attributes, typed. */
export const embedAttrsOf = (node: Node): EmbedAttrs => ({
  ...mediaAttrsOf(node),
  url: text(node.attrs.url) ?? "",
  height: typeof node.attrs.height === "number" ? node.attrs.height : null,
});

/** A bookmark's attributes, typed. */
export const bookmarkAttrsOf = (node: Node): BookmarkAttrs => ({
  url: text(node.attrs.url) ?? "",
  title: text(node.attrs.title),
  description: text(node.attrs.description),
  image: text(node.attrs.image),
  icon: text(node.attrs.icon),
});

const safe = (value: string | null): string | null => (value && isSafeEmbedSrc(value) ? value : null);

/**
 * The providers of the editor each schema was made for. `toDOM` sees only the node, so `defineEmbed`
 * notes its editor's providers (`embedProviders`) against the schema as the editor is made, and the
 * HTML frames what they make of each link. A schema no editor noted, made by hand from these specs,
 * frames nothing. Two editors that share one schema serialize with the providers of the last made.
 */
const configured = new WeakMap<Schema, readonly EmbedProvider[]>();

/** Serialize embeds in `schema` with `providers`: what `defineEmbed` does as its editor is made. */
export const serializeEmbedsWith = (schema: Schema, providers: readonly EmbedProvider[]) => void configured.set(schema, providers);

/** The frame a link gets in HTML: what one of the editor's providers makes of it, never a stored address. */
const htmlFrame = (schema: Schema, url: string) => resolveEmbed(url, configured.get(schema) ?? []);

/**
 * A page from another site in a frame, with an optional caption: `<figure data-node="embed"><iframe>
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
      tag: "figure[data-node=embed]",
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
    const attrs = embedAttrsOf(node);
    const { url, width, height } = attrs;
    // Framed by what the editor's providers make of the link, never by an address the document holds.
    const resolved = htmlFrame(node.type.schema, url);
    const figure: Record<string, string> = { "data-node": "embed", "data-url": url, ...mediaFigureAttrs(attrs) };
    if (resolved) figure["data-provider"] = resolved.provider.name;
    if (width) figure["data-width"] = String(width);
    if (height) figure["data-height"] = String(height);
    const frame: DOMOutputSpec | null = resolved
      ? [
          "iframe",
          {
            src: resolved.src,
            // The page that shows saved HTML may be on the frame's origin, so never `allow-same-origin`.
            sandbox: frameSandbox(resolved.provider, { sameOrigin: true }),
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
 * A link as a card, with an optional caption: `<figure data-node="bookmark"><a href>…</a><figcaption>`.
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
      tag: "figure[data-node=bookmark]",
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
    const { url, title, description, image, icon } = bookmarkAttrsOf(node);
    const href = parseEmbedURL(url)?.href ?? null;
    const card: DOMOutputSpec[] = [["span", { "data-slot": "bookmark-title" }, title ?? url]];
    if (description) card.push(["span", { "data-slot": "bookmark-description" }, description]);
    if (icon && isSafeEmbedSrc(icon)) card.push(["img", { "data-slot": "bookmark-icon", src: icon, alt: "" }]);
    if (image && isSafeEmbedSrc(image)) card.push(["img", { "data-slot": "bookmark-image", src: image, alt: "" }]);
    return ["figure", { "data-node": "bookmark", "data-url": url }, ["a", { href, rel: "noopener noreferrer", target: "_blank" }, ...card], ["figcaption", 0]];
  },
};
