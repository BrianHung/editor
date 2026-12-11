import { defineFacet } from "@editor-components/core";
import { isSafeURL } from "@editor-components/extensions/link";

/** What a provider makes of a link it knows: the address to frame, and how big the frame starts. */
export interface EmbedMatch {
  /** The `https:` address the iframe loads. */
  src: string;
  /** Width over height, for content that keeps its shape (a video): the frame's height follows its width. */
  aspectRatio?: number;
  /** The frame's starting height in CSS pixels, for content without a fixed shape. Ignored with `aspectRatio`. */
  height?: number;
}

/**
 * A site whose links can be embedded: how a link becomes a frame, and what that frame may do. The
 * package names no site: the app passes its own (`defineEmbed({ providers })`), written by hand or
 * copied from the registry's `embed-provider-*` recipes. The first provider that matches a link wins.
 *
 * ```ts
 * const loom: EmbedProvider = {
 *   name: "loom",
 *   title: "Loom",
 *   match(url) {
 *     const id = url.hostname.replace(/^www\./, "") === "loom.com" && /^\/share\/([\w-]+)/.exec(url.pathname)?.[1];
 *     return id ? { src: `https://www.loom.com/embed/${id}`, aspectRatio: 16 / 9 } : null;
 *   },
 *   sandbox: ["allow-scripts", "allow-same-origin", "allow-popups", "allow-presentation"],
 *   allow: ["fullscreen", "picture-in-picture"],
 * };
 * ```
 */
export interface EmbedProvider {
  /** A stable id, as views and HTML give it in `data-provider`: `"youtube"`. */
  name: string;
  /** Its name for people: `"YouTube"`. */
  title: string;
  /**
   * The frame for a link, or null when the link isn't this provider's. Only `https:` links without
   * credentials reach it, and a `src` that isn't one too is refused: the link then doesn't embed.
   */
  match(url: URL): EmbedMatch | null;
  /**
   * The iframe's `sandbox` allowances, as few as the content needs: `["allow-scripts",
   * "allow-same-origin"]`. `allow-top-navigation` (in any form), `allow-modals` and `allow-downloads`
   * are dropped: an embed may never navigate your page, block it with a dialog or start a download.
   */
  sandbox: readonly string[];
  /**
   * Features the frame may use (its `allow` attribute), by name: `["fullscreen", "picture-in-picture"]`.
   * Each is granted to the frame's own origin only. None by default.
   */
  allow?: readonly string[];
}

/**
 * The providers an editor embeds links from, highest priority first. None by default:
 * `defineEmbed({ providers })` adds the app's, and `embedProviders.of(provider)` adds one from
 * anywhere else in the editor's extensions.
 */
export const embedProviders = defineFacet<EmbedProvider>({ static: true, name: "embedProviders" });

/** Only `https:`, never a relative address: a frame loads another site. */
const HTTPS = { schemes: ["https"], relative: false };

/**
 * A link someone pasted or typed, as a URL to embed, or null when it can't be one. Only `https:`
 * links are taken; a bare domain (`youtu.be/…`) gets `https://`. `http:`, `javascript:`, `data:`
 * and links carrying a user name or password are refused.
 */
export function parseEmbedURL(input: string): URL | null {
  const text = input.trim();
  // One token: a space or control character inside isn't a link (and can hide a scheme, `java\tscript:`).
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the control characters are the point.
  if (!text || /[\s\u0000-\u001f\u007f]/.test(text)) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) && !/^[a-z\d.-]+:\d+(\/|$)/i.test(text) ? text : `https://${text}`;
  if (!isSafeURL(withScheme, HTTPS)) return null;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.username || url.password || !url.hostname.includes(".")) return null;
  return url;
}

/** Whether an address is one an iframe may load: an `https:` URL. */
export const isSafeEmbedSrc = (src: string): boolean => isSafeURL(src, HTTPS) && parseEmbedURL(src) !== null;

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

/**
 * The frame for a link: the first provider that matches it, or null when none does or the link or
 * the provider's frame isn't `https:`.
 */
export function resolveEmbed(input: string, providers: readonly EmbedProvider[]): ResolvedEmbed | null {
  const url = parseEmbedURL(input);
  if (!url) return null;
  for (const provider of providers) {
    let match: EmbedMatch | null;
    try {
      match = provider.match(new URL(url.href));
    } catch {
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
 * A provider's `sandbox`, as a frame gets it: well-formed allowances only, never those that would
 * let it navigate the page, open dialogs or download, and without `allow-same-origin` when
 * `sameOrigin`, which together with `allow-scripts` would let it lift its own sandbox.
 */
export function frameSandbox(provider: EmbedProvider, { sameOrigin }: { sameOrigin: boolean }): string {
  return provider.sandbox.filter((token) => /^allow-[a-z-]+$/.test(token) && !NEVER.test(token) && !(sameOrigin && token === "allow-same-origin")).join(" ");
}

/**
 * The attributes of a frame for a resolved link: its `sandbox` and `allow` from its provider,
 * lazy loading and a strict referrer policy. A frame on the page's own origin never gets
 * `allow-same-origin` (see `frameSandbox`).
 */
export function embedFrameAttrs(
  embed: Pick<ResolvedEmbed, "src" | "provider">,
  pageOrigin: string | null = typeof location === "undefined" ? null : location.origin,
) {
  const sameOrigin = pageOrigin !== null && new URL(embed.src).origin === pageOrigin;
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

/**
 * Any `https:` page, framed as it is. Opt-in: pass `defineEmbed({ generic: true })` to embed links no
 * other provider takes, after them. Its frame may run scripts, keep its own site's
 * storage and open links in new tabs, and nothing else.
 */
export const genericProvider: EmbedProvider = {
  name: "iframe",
  title: "Embed",
  match: (url) => ({ src: url.href, height: DEFAULT_HEIGHT }),
  sandbox: PAGE_SANDBOX,
};
