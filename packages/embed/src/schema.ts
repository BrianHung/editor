import { type MediaAttrs, type MediaWidth, mediaAttrs, mediaFigureAttrs, parseMediaFigure, parseMediaSize, parseMediaWidth } from "@editor-components/media";
import { attrsReader } from "@editor-components/core";
import { type AttributeSpec, type DOMOutputSpec, DOMSerializer, type Node, type NodeSpec } from "prosemirror-model";
import {
  bookmarkPicture,
  EMBED_REFERRER_POLICY,
  type EmbedProvider,
  frameSandbox,
  isSafeEmbedSrc,
  parseEmbedURL,
  type ResolvedEmbed,
  resolveEmbed,
} from "./providers";

/** An embed's attributes: its link and its box. The frame is made from the link each time it is drawn. */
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

/** The link an embed and a bookmark both hold. */
const urlAttrs = { url: { default: "", validate: "string" } } as const satisfies Record<string, AttributeSpec>;

const urlAttrsOf = attrsReader(urlAttrs);

/** The link of an embed or a bookmark. */
export const linkedURLOf = (node: Node): string => urlAttrsOf(node).url;

const embedAttrs = {
  ...urlAttrs,
  ...mediaAttrs,
  height: { default: null, validate: "number|null" },
} as const satisfies Record<string, AttributeSpec>;

const bookmarkAttrs = {
  ...urlAttrs,
  title: { default: null, validate: "string|null" },
  description: { default: null, validate: "string|null" },
  image: { default: null, validate: "string|null" },
  icon: { default: null, validate: "string|null" },
} as const satisfies Record<string, AttributeSpec>;

/** An embed's attributes, typed. */
export const embedAttrsOf: (node: Node) => EmbedAttrs = attrsReader(embedAttrs);

/** A bookmark's attributes, typed. */
export const bookmarkAttrsOf: (node: Node) => BookmarkAttrs = attrsReader(bookmarkAttrs);

const safe = (value: string | null): string | null => (value && isSafeEmbedSrc(value) ? value : null);

/** A page from another site in a frame, with its caption as content: `<figure data-node="embed">`. */
export const embedSpec: NodeSpec = {
  group: "block",
  content: "inline*",
  marks: "_",
  // The caption stays inside: Backspace at its start never joins it to the block above.
  isolating: true,
  defining: true,
  selectable: true,
  draggable: true,
  attrs: embedAttrs,
  parseDOM: [
    {
      tag: "figure[data-node=embed]",
      getAttrs: (dom) => {
        const frame = dom.querySelector("iframe");
        return {
          // The stored frame is never trusted: only its address is kept, as the link.
          url: parseEmbedURL(dom.getAttribute("data-url") ?? "")?.href ?? safe(frame?.getAttribute("src") ?? null) ?? "",
          width: parseMediaWidth(dom.getAttribute("data-width")),
          height: parseMediaSize(dom.getAttribute("data-height")),
          ...parseMediaFigure(dom),
        };
      },
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
    {
      tag: "iframe[src]",
      getAttrs: (dom) => {
        const url = safe(dom.getAttribute("src"));
        return url ? { url, width: parseMediaWidth(dom.getAttribute("width")), height: parseMediaSize(dom.getAttribute("height")) } : false;
      },
    },
  ],
  // The link and its box: a frame needs the editor's providers, which `embedSerializer` is given.
  toDOM: (node) => embedDOM(node, null),
};

/** An embed as HTML: framed as `resolved` says, never by an address the document holds; without it, its link alone. */
function embedDOM(node: Node, resolved: ResolvedEmbed | null): DOMOutputSpec {
  const attrs = embedAttrsOf(node);
  const { url, width, height } = attrs;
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
}

/**
 * `base` with embeds framed by what `providers` make of each link, for saved HTML. The schema's own
 * `toDOM` writes an embed's link and box, with no frame.
 */
export function embedSerializer(base: DOMSerializer, providers: readonly EmbedProvider[]): DOMSerializer {
  return new DOMSerializer({ ...base.nodes, embed: (node) => embedDOM(node, resolveEmbed(embedAttrsOf(node).url, providers)) }, base.marks);
}

/** A link as a card, with its caption as content: `<figure data-node="bookmark">`. */
export const bookmarkSpec: NodeSpec = {
  group: "block",
  content: "inline*",
  marks: "_",
  isolating: true,
  defining: true,
  selectable: true,
  draggable: true,
  attrs: bookmarkAttrs,
  parseDOM: [
    {
      tag: "figure[data-node=bookmark]",
      getAttrs: (dom) => {
        const link = dom.querySelector("a[href]");
        const url = parseEmbedURL(link?.getAttribute("href") ?? dom.getAttribute("data-url") ?? "")?.href;
        if (!url) return false;
        const text = (slot: string) => dom.querySelector(`[data-slot=${slot}]`)?.textContent?.trim() || null;
        // A card that was never looked up has no title slot; one looked up in vain has an empty one.
        const title = dom.querySelector("[data-slot=bookmark-title]");
        return {
          url,
          title: title ? (title.textContent?.trim() ?? "") : null,
          description: text("bookmark-description"),
          image: bookmarkPicture(dom.querySelector("[data-slot=bookmark-image]")?.getAttribute("src"), url),
          icon: bookmarkPicture(dom.querySelector("[data-slot=bookmark-icon]")?.getAttribute("src"), url),
        };
      },
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
  ],
  toDOM: (node): DOMOutputSpec => {
    const { url, title, description, image, icon } = bookmarkAttrsOf(node);
    const href = parseEmbedURL(url)?.href ?? null;
    // Without a title, the link stands in for one, in its own slot, so it isn't read back as the title.
    const card: DOMOutputSpec[] = [title === null ? ["span", { "data-slot": "bookmark-url" }, url] : ["span", { "data-slot": "bookmark-title" }, title]];
    if (description) card.push(["span", { "data-slot": "bookmark-description" }, description]);
    if (icon && isSafeEmbedSrc(icon)) card.push(["img", { "data-slot": "bookmark-icon", src: icon, alt: "" }]);
    if (image && isSafeEmbedSrc(image)) card.push(["img", { "data-slot": "bookmark-image", src: image, alt: "" }]);
    return ["figure", { "data-node": "bookmark", "data-url": url }, ["a", { href, rel: "noopener noreferrer", target: "_blank" }, ...card], ["figcaption", 0]];
  },
};
