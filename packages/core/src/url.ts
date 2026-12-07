/** Which URLs `isSafeURL` lets through. */
export interface SafeURLOptions {
  /** The schemes a URL may have, lower case and without the colon. Default `["http", "https", "mailto", "tel"]`. */
  schemes?: readonly string[];
  /**
   * The `data:` URLs it may be, by media type: prefixes (`["image/"]`), or a test of the type. By
   * default none: a `data:` URL can hold a page or a script.
   */
  data?: readonly string[] | ((type: string) => boolean);
  /** Whether a URL without a scheme (`/docs`, `#top`, `a.png`) may be. Default true. */
  relative?: boolean;
}

const LINK_SCHEMES = ["http", "https", "mailto", "tel"];

/**
 * Whether a URL is safe to keep in a document and hand to a browser: one of `schemes`, a `data:`
 * URL of an allowed type, or a relative one. Anything else (`javascript:`, `vbscript:`, a `data:`
 * page) is refused, as is an empty URL. Every URL the packages write into the DOM (a link's
 * `href`, a picture's `src`, a frame's `src`) passes this first:
 *
 * ```ts
 * isSafeURL(href); // a link
 * isSafeURL(src, { schemes: ["http", "https", "blob"], data: ["image/"] }); // a picture
 * isSafeURL(src, { schemes: ["https"], relative: false }); // a frame
 * ```
 *
 * The scheme is read as a browser reads it: browsers drop tabs and newlines anywhere in a URL, and
 * spaces and control characters at its ends, so `java\tscript:` is `javascript:`.
 */
export function isSafeURL(url: string, { schemes = LINK_SCHEMES, data, relative = true }: SafeURLOptions = {}): boolean {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the control characters are the point.
  const read = url.replace(/[\u0000- \u007f]/g, "");
  if (!read) return false;
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(read)?.[1]?.toLowerCase();
  if (scheme === undefined) return relative;
  if (scheme !== "data") return schemes.includes(scheme);
  const type = /^data:([^;,]*)/i.exec(read)?.[1]?.toLowerCase() ?? "";
  return typeof data === "function" ? data(type) : !!data?.some((prefix) => type.startsWith(prefix));
}
