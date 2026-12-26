import { type MediaAttrs, type MediaWidth, mediaBlock } from "@editor-components/media";
import { attrsReader, Facet } from "@editor-components/core";
import { type AttributeSpec, type DOMOutputSpec, DOMSerializer, type Node, type NodeSpec } from "prosemirror-model";
import { link } from "@editor-components/extensions/link";

/** What a provider makes of a link it knows: the address to frame, and how big the frame starts. */
export interface EmbedMatch {
  /** The `https:` address the iframe loads. */
  src: string;
  /** Width over height, for content that keeps its shape (a video): the frame's height follows its width. */
  aspectRatio?: number | undefined;
  /** The frame's starting height in CSS pixels, for content without a fixed shape. Ignored with `aspectRatio`. */
  height?: number | undefined;
}

/** A site whose links can be embedded: how a link becomes a frame, and what that frame may do. */
export interface EmbedProvider {
  /** A stable id, as views and HTML give it in `data-provider`: `"video-site"`. */
  name: string;
  /** Its name for people: `"Video Site"`. */
  title: string;
  /** The frame for an `https:` link, or null when the link isn't this provider's. */
  match(url: URL): EmbedMatch | null;
  /** The iframe's `sandbox` allowances, less any that would navigate the page, open dialogs or download. */
  sandbox: readonly string[];
  /** Features the frame may use on its own origin, by name: its `allow` attribute. */
  allow?: readonly string[] | undefined;
}

/** The providers an editor embeds links from, highest priority first. */
export const embedProvider = Facet.define<EmbedProvider>({ name: "embedProvider" });

/** Only `https:`, never a relative address: a frame loads another site. */
const HTTPS = { schemes: ["https"], relative: false };

/**
 * A link as an `https:` URL to embed, or null. A bare domain gets `https://`; other schemes,
 * credentials and relative paths (`/logo.png`, which isn't the domain `logo.png`) are refused.
 */
export function parseEmbedURL(input: string): URL | null {
  const text = input.trim();
  // One token: a space or control character inside isn't a link (and can hide a scheme, `java\tscript:`).
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the control characters are the point.
  if (!text || /[\s\u0000-\u001f\u007f]/.test(text)) return null;
  if (/^(?:\/(?!\/)|\.|\?|#)/.test(text)) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[a-z\d.-]+:\d+(\/|$)/i.test(text) ? text : `https://${text}`;
  if (!link.isSafeURL(withScheme, HTTPS)) return null;
  if (!URL.canParse(withScheme)) return null;
  const url = new URL(withScheme);
  if (url.username || url.password || !url.hostname.includes(".")) return null;
  return url;
}

/** Whether an address is one an iframe may load: an `https:` URL. */
export const isSafeEmbedSrc = (src: string): boolean => link.isSafeURL(src, HTTPS) && parseEmbedURL(src) !== null;

/** A link resolved to a frame: the provider that took it and the frame it makes. */
export interface ResolvedEmbed {
  provider: EmbedProvider;
  /** The link as given, with `https://` added if it had no scheme. */
  url: string;
  src: string;
  /** Width over height, or null when the frame has its own height. */
  aspectRatio: number | null;
  /** The frame's starting height, when it has no aspect ratio. */
  height: number | null;
}

/** The frame the first matching provider makes for a link, or null. */
export function resolveEmbed(input: string, providers: readonly EmbedProvider[]): ResolvedEmbed | null {
  const url = parseEmbedURL(input);
  if (!url) return null;
  for (const provider of providers) {
    let match: EmbedMatch | null;
    try {
      match = provider.match(new URL(url.href));
    } catch {
      // A provider of the app's that throws on a link it can't read doesn't match it; the next is asked.
      match = null;
    }
    if (!match || !isSafeEmbedSrc(match.src)) continue;
    const aspectRatio = match.aspectRatio && match.aspectRatio > 0 ? match.aspectRatio : null;
    return { provider, url: url.href, src: match.src, aspectRatio, height: aspectRatio ? null : (match.height ?? DEFAULT_HEIGHT) };
  }
  return null;
}

/** The starting height of a frame whose provider gives none. */
const DEFAULT_HEIGHT = 400;

/** The `referrerpolicy` every frame has: the page's origin is sent, never its path. */
const EMBED_REFERRER_POLICY = "strict-origin-when-cross-origin";

/** Sandbox allowances no embed gets, whatever its provider asks for. */
const NEVER = /^allow-(top-navigation(-.*)?|modals|downloads)$/;

/**
 * Sandbox allowances every browser knows. Safari logs an error for each allowance it doesn't
 * (`allow-presentation`) wherever the attribute is set, so a frame whose browser is unknown (drawn on
 * a server, hydrating, saved as HTML) gets only these.
 */
const PORTABLE = new Set(["allow-forms", "allow-pointer-lock", "allow-popups", "allow-popups-to-escape-sandbox", "allow-same-origin", "allow-scripts"]);

/**
 * A provider's `sandbox` as a frame gets it, without `allow-same-origin` when `sameOrigin`: with
 * `allow-scripts`, it would let the frame lift its own sandbox. Only what the frame's browser knows:
 * what `doc`'s frames support when given the document the frame is made in, else what every
 * browser does (`PORTABLE`). Every frame's sandbox is made here.
 */
function frameSandbox(provider: EmbedProvider, { sameOrigin, doc = null }: { sameOrigin: boolean; doc?: Document | null }): string {
  const known = doc?.createElement("iframe").sandbox;
  return provider.sandbox
    .filter(
      (token) =>
        /^allow-[a-z-]+$/.test(token) &&
        !NEVER.test(token) &&
        !(sameOrigin && token === "allow-same-origin") &&
        (known ? known.supports(token) : PORTABLE.has(token)),
    )
    .join(" ");
}

/**
 * The attributes of a frame for a resolved link, made in `doc` when given, with its sandbox, `allow`,
 * lazy loading and referrer policy. A page whose origin isn't known (`null`: drawn on a server) is
 * taken for the frame's own, as the schema's `toDOM` takes it, so the frame never gets
 * `allow-same-origin` beside `allow-scripts` there.
 */
export function embedFrameAttrs(
  embed: Pick<ResolvedEmbed, "src" | "provider">,
  pageOrigin: string | null = typeof location === "undefined" ? null : location.origin,
  doc: Document | null = null,
) {
  const sameOrigin = pageOrigin === null || new URL(embed.src).origin === pageOrigin;
  return {
    src: embed.src,
    sandbox: frameSandbox(embed.provider, { sameOrigin, doc }),
    // A feature by name only, so for the frame's own origin: never an origin list or `*`.
    allow: (embed.provider.allow ?? []).filter((feature) => /^[a-z][a-z-]*$/.test(feature)).join("; "),
    referrerPolicy: EMBED_REFERRER_POLICY,
    loading: "lazy",
    title: embed.provider.title,
  } as const;
}

/** What a page's frame may do: run its scripts, keep its own site's storage and open links in new tabs. */
const PAGE_SANDBOX = ["allow-scripts", "allow-same-origin", "allow-popups"] as const;

export const genericProvider: EmbedProvider = {
  name: "iframe",
  title: "Embed",
  match: (url) => ({ src: url.href, height: DEFAULT_HEIGHT }),
  sandbox: PAGE_SANDBOX,
};

/**
 * A bookmark's picture (`og:image`, an icon) as a bookmark keeps it: a path resolved against the
 * page it is of (`/logo.png` on that page's host), then taken as `parseEmbedURL` takes a link; null
 * for none or an unsafe one. For the package's own entry points, through `#internal`.
 */
export function bookmarkPicture(src: string | null | undefined, page: string): string | null {
  if (!src?.trim()) return null;
  let resolved = src.trim();
  if (page && URL.canParse(resolved, page)) resolved = new URL(resolved, page).href;
  return parseEmbedURL(resolved)?.href ?? null;
}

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

/** The attributes of either of the package's blocks: an embed's, or a bookmark's. */
export type EmbedBlockAttrs = EmbedAttrs | BookmarkAttrs;

declare module "@editor-components/media" {
  /** Embeds and bookmarks are media blocks: `mediaBlock.insert("embed", attrs)` takes an embed's. */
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
  ...mediaBlock.attrs,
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
          width: mediaBlock.parseWidth(dom.getAttribute("data-width")),
          height: mediaBlock.parseSize(dom.getAttribute("data-height")),
          ...mediaBlock.parseFigure(dom),
        };
      },
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
    {
      tag: "iframe[src]",
      getAttrs: (dom) => {
        const url = safe(dom.getAttribute("src"));
        return url ? { url, width: mediaBlock.parseWidth(dom.getAttribute("width")), height: mediaBlock.parseSize(dom.getAttribute("height")) } : false;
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
  const figure: Record<string, string> = { "data-node": "embed", "data-url": url, ...mediaBlock.figureAttrs(attrs) };
  if (resolved) figure["data-provider"] = resolved.provider.name;
  if (width) figure["data-width"] = String(width);
  if (height) figure["data-height"] = String(height);
  const frame: DOMOutputSpec | null = resolved
    ? [
        "iframe",
        {
          "data-slot": "embed-frame",
          src: resolved.src,
          // The page that shows saved HTML may be on the frame's origin, so never `allow-same-origin`.
          sandbox: frameSandbox(resolved.provider, { sameOrigin: true }),
          referrerpolicy: EMBED_REFERRER_POLICY,
          loading: "lazy",
          title: resolved.provider.title,
        },
      ]
    : null;
  return frame ? ["figure", figure, frame, mediaBlock.caption] : ["figure", figure, mediaBlock.caption];
}

export function embedSerializer(base: DOMSerializer, providers: readonly EmbedProvider[]): DOMSerializer {
  return new DOMSerializer({ ...base.nodes, embed: (node) => embedDOM(node, resolveEmbed(embedAttrsOf(node).url, providers)) }, base.marks);
}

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
    return [
      "figure",
      { "data-node": "bookmark", "data-url": url },
      ["a", { "data-slot": "bookmark-card", href, rel: "noopener noreferrer", target: "_blank" }, ...card],
      mediaBlock.caption,
    ];
  },
};
