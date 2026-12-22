import { Facet } from "@editor-components/core";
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
export const DEFAULT_HEIGHT = 400;

/** The `referrerpolicy` every frame has: the page's origin is sent, never its path. */
export const EMBED_REFERRER_POLICY = "strict-origin-when-cross-origin";

/** Sandbox allowances no embed gets, whatever its provider asks for. */
const NEVER = /^allow-(top-navigation(-.*)?|modals|downloads)$/;

/**
 * A provider's `sandbox` as a frame gets it, without `allow-same-origin` when `sameOrigin`: with
 * `allow-scripts`, it would let the frame lift its own sandbox.
 */
export function frameSandbox(provider: EmbedProvider, { sameOrigin }: { sameOrigin: boolean }): string {
  return provider.sandbox.filter((token) => /^allow-[a-z-]+$/.test(token) && !NEVER.test(token) && !(sameOrigin && token === "allow-same-origin")).join(" ");
}

/**
 * The attributes of a frame for a resolved link, with its sandbox, `allow`, lazy loading and
 * referrer policy. A page whose origin isn't known (`null`: drawn on a server) is taken for the
 * frame's own, as the schema's `toDOM` takes it, so the frame never gets `allow-same-origin` beside
 * `allow-scripts` there.
 */
export function embedFrameAttrs(
  embed: Pick<ResolvedEmbed, "src" | "provider">,
  pageOrigin: string | null = typeof location === "undefined" ? null : location.origin,
) {
  const sameOrigin = pageOrigin === null || new URL(embed.src).origin === pageOrigin;
  return {
    src: embed.src,
    sandbox: frameSandbox(embed.provider, { sameOrigin }),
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
