import { defineFacet, isSafeURL } from "@editor-components/core";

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
 * A site whose links can be embedded: how a link becomes a frame, and what that frame may do.
 * Add one with `embedProviders.of(provider)`; the first provider that matches a link wins.
 */
export interface EmbedProvider {
  /** A stable id, kept in the document: `"youtube"`. */
  name: string;
  /** Its name for people: `"YouTube"`. */
  title: string;
  /** The frame for a link, or null when the link isn't this provider's. Only `https:` links reach it. */
  match(url: URL): EmbedMatch | null;
  /**
   * The iframe's `sandbox` allowances, as few as the content needs: `["allow-scripts",
   * "allow-same-origin"]`. `allow-top-navigation` and `allow-modals` are never needed for an embed.
   */
  sandbox: readonly string[];
  /** Features the frame may use (its `allow` attribute): `["fullscreen", "picture-in-picture"]`. None by default. */
  allow?: readonly string[];
}

/**
 * The providers an editor embeds links from, highest priority first. `defineEmbed()` adds the
 * built-in ones; add your own with `embedProviders.of(provider)`.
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

/**
 * The attributes of a frame for a resolved link: its `sandbox` and `allow` from its provider,
 * lazy loading and a strict referrer policy. A frame on the page's own origin never gets
 * `allow-same-origin`, which together with `allow-scripts` would let it lift its own sandbox.
 */
export function embedFrameAttrs(
  embed: Pick<ResolvedEmbed, "src" | "provider">,
  pageOrigin: string | null = typeof location === "undefined" ? null : location.origin,
) {
  const sameOrigin = pageOrigin !== null && new URL(embed.src).origin === pageOrigin;
  const sandbox = embed.provider.sandbox.filter((token) => /^allow-[a-z-]+$/.test(token) && !(sameOrigin && token === "allow-same-origin"));
  return {
    src: embed.src,
    sandbox: sandbox.join(" "),
    allow: (embed.provider.allow ?? []).join("; "),
    referrerPolicy: EMBED_REFERRER_POLICY,
    loading: "lazy",
    title: embed.provider.title,
  } as const;
}

const host = (url: URL) => url.hostname.toLowerCase().replace(/^(www|m)\./, "");
const VIDEO = 16 / 9;
const PLAYER_SANDBOX = ["allow-scripts", "allow-same-origin", "allow-popups", "allow-presentation"] as const;
const PAGE_SANDBOX = ["allow-scripts", "allow-same-origin", "allow-popups"] as const;

/** `1h2m3s`, `90s` or `90` as seconds. */
function seconds(value: string | null): number | null {
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value);
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  if (!parts?.[0]) return null;
  return Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0);
}

/** YouTube: `watch?v=`, `youtu.be/`, `shorts/`, `live/` and `embed/` links, played from youtube-nocookie.com. */
const youtube: EmbedProvider = {
  name: "youtube",
  title: "YouTube",
  match(url) {
    const h = host(url);
    let id: string | null = null;
    let shorts = false;
    if (h === "youtu.be") id = url.pathname.slice(1).split("/")[0] ?? null;
    else if (h === "youtube.com" || h === "music.youtube.com" || h === "youtube-nocookie.com") {
      const [, first, second] = url.pathname.split("/");
      if (first === "watch") id = url.searchParams.get("v");
      else if (first === "shorts" || first === "live" || first === "embed" || first === "v") {
        id = second ?? null;
        shorts = first === "shorts";
      }
    }
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    const src = new URL(`https://www.youtube-nocookie.com/embed/${id}`);
    const start = seconds(url.searchParams.get("t") ?? url.searchParams.get("start"));
    if (start) src.searchParams.set("start", String(start));
    const list = url.searchParams.get("list");
    if (list && /^[\w-]+$/.test(list)) src.searchParams.set("list", list);
    return { src: src.href, aspectRatio: shorts ? 9 / 16 : VIDEO };
  },
  sandbox: PLAYER_SANDBOX,
  allow: ["fullscreen", "picture-in-picture", "encrypted-media"],
};

/** Vimeo: `vimeo.com/<id>`, unlisted `vimeo.com/<id>/<hash>`, channel and player links; played without tracking. */
const vimeo: EmbedProvider = {
  name: "vimeo",
  title: "Vimeo",
  match(url) {
    const h = host(url);
    if (h !== "vimeo.com" && h !== "player.vimeo.com") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    const at = parts.findIndex((part) => /^\d+$/.test(part));
    if (at < 0) return null;
    const src = new URL(`https://player.vimeo.com/video/${parts[at]}`);
    const next = parts[at + 1];
    const hash = url.searchParams.get("h") ?? (next && /^[\da-f]+$/i.test(next) ? next : null);
    if (hash) src.searchParams.set("h", hash);
    src.searchParams.set("dnt", "1");
    return { src: src.href, aspectRatio: VIDEO };
  },
  sandbox: PLAYER_SANDBOX,
  allow: ["fullscreen", "picture-in-picture", "encrypted-media"],
};

/** Loom: `loom.com/share/<id>` and `loom.com/embed/<id>`. */
const loom: EmbedProvider = {
  name: "loom",
  title: "Loom",
  match(url) {
    if (host(url) !== "loom.com") return null;
    const [, kind, id] = url.pathname.split("/");
    if ((kind !== "share" && kind !== "embed") || !id || !/^[\w-]+$/.test(id)) return null;
    return { src: `https://www.loom.com/embed/${id}`, aspectRatio: VIDEO };
  },
  sandbox: PLAYER_SANDBOX,
  allow: ["fullscreen", "picture-in-picture"],
};

/** Figma: design, prototype, FigJam and slides links, through Figma's embed page. */
const figma: EmbedProvider = {
  name: "figma",
  title: "Figma",
  match(url) {
    if (host(url) !== "figma.com") return null;
    const [, kind, key] = url.pathname.split("/");
    if (!kind || !["file", "design", "proto", "board", "slides"].includes(kind) || !key || !/^[\w-]+$/.test(key)) return null;
    const src = new URL("https://www.figma.com/embed");
    src.searchParams.set("embed_host", "share");
    src.searchParams.set("url", url.href);
    return { src: src.href, height: 450 };
  },
  sandbox: PAGE_SANDBOX,
  allow: ["fullscreen", "clipboard-write"],
};

/** CodePen: a pen (`codepen.io/<user>/pen/<id>`), showing its result. */
const codepen: EmbedProvider = {
  name: "codepen",
  title: "CodePen",
  match(url) {
    if (host(url) !== "codepen.io") return null;
    const [, user, kind, id] = url.pathname.split("/");
    if (!user || (kind !== "pen" && kind !== "embed") || !id || !/^[\w-]+$/.test(user) || !/^[\w-]+$/.test(id)) return null;
    return { src: `https://codepen.io/${user}/embed/${id}?default-tab=result`, height: 400 };
  },
  // A pen is a page of its own: its forms may submit, inside the frame.
  sandbox: [...PAGE_SANDBOX, "allow-forms"],
};

/** Google Maps: a place, a search or a spot (`/maps/place/…`, `/maps/@lat,lng,zoom`, `?q=`), with no API key. */
const googleMaps: EmbedProvider = {
  name: "google-maps",
  title: "Google Maps",
  match(url) {
    const h = host(url);
    const onMaps = h === "maps.google.com" || ((h === "google.com" || /^google\.[a-z.]+$/.test(h)) && url.pathname.startsWith("/maps"));
    if (!onMaps) return null;
    const src = new URL("https://www.google.com/maps");
    const place = /\/maps\/(?:place|search)\/([^/]+)/.exec(url.pathname)?.[1];
    const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?/.exec(url.pathname);
    const query = url.searchParams.get("q") ?? url.searchParams.get("query");
    if (place) src.searchParams.set("q", decodeURIComponent(place.replace(/\+/g, " ")));
    else if (query) src.searchParams.set("q", query);
    else if (at) src.searchParams.set("q", `${at[1]},${at[2]}`);
    else return null;
    if (at?.[3]) src.searchParams.set("z", String(Math.round(Number(at[3]))));
    src.searchParams.set("output", "embed");
    return { src: src.href, height: 400 };
  },
  sandbox: PAGE_SANDBOX,
  allow: ["fullscreen"],
};

/** Spotify: a track, album, playlist, episode, show or artist, in Spotify's player. */
const spotify: EmbedProvider = {
  name: "spotify",
  title: "Spotify",
  match(url) {
    if (host(url) !== "open.spotify.com") return null;
    const parts = url.pathname.split("/").filter((part) => part && !part.startsWith("intl-") && part !== "embed");
    const [kind, id] = parts;
    if (!kind || !["track", "album", "playlist", "episode", "show", "artist"].includes(kind) || !id || !/^\w+$/.test(id)) return null;
    // A track or an episode is one row; the others list theirs.
    return { src: `https://open.spotify.com/embed/${kind}/${id}`, height: kind === "track" || kind === "episode" ? 152 : 352 };
  },
  sandbox: PLAYER_SANDBOX,
  allow: ["encrypted-media", "fullscreen"],
};

/** X (Twitter): a post (`x.com/<user>/status/<id>`), through X's own embed page; no script runs in yours. */
const x: EmbedProvider = {
  name: "x",
  title: "X",
  match(url) {
    const h = host(url);
    if (h !== "x.com" && h !== "twitter.com" && h !== "mobile.twitter.com") return null;
    const id = /^\/[\w]+\/status(?:es)?\/(\d+)/.exec(url.pathname)?.[1];
    if (!id) return null;
    return { src: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`, height: 560 };
  },
  sandbox: PAGE_SANDBOX,
};

/**
 * Any `https:` page, framed as it is. Not among the built-in providers: pass `defineEmbed({ generic:
 * true })` to embed links no other provider takes. Its frame may run scripts, keep its own site's
 * storage and open links in new tabs, and nothing else.
 */
export const genericProvider: EmbedProvider = {
  name: "iframe",
  title: "Embed",
  match: (url) => ({ src: url.href, height: DEFAULT_HEIGHT }),
  sandbox: PAGE_SANDBOX,
};

/** The built-in providers by name, to pick from: `defineEmbed({ providers: [providers.youtube, providers.figma] })`. */
export const providers = { youtube, vimeo, loom, figma, codepen, googleMaps, spotify, x } as const;

/** The built-in providers, in the order they're tried. */
export const builtinProviders: readonly EmbedProvider[] = Object.values(providers);
