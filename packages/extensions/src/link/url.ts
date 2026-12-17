/** Which URLs `isSafeURL` lets through. */
export interface SafeURLOptions {
  /** The schemes a URL may have, lower case and without the colon. Default `["http", "https", "mailto", "tel"]`. */
  schemes?: readonly string[] | undefined;
  /**
   * The `data:` URLs it may be, by media type: prefixes (`["image/"]`), or a test of the type. By
   * default none: a `data:` URL can hold a page or a script.
   */
  data?: readonly string[] | ((type: string) => boolean) | undefined;
  /** Whether a URL without a scheme (`/docs`, `#top`, `a.png`) may be. Default true. */
  relative?: boolean | undefined;
}

const LINK_SCHEMES = ["http", "https", "mailto", "tel"];

/**
 * Whether a URL is safe to keep and hand to a browser: one of `schemes`, a `data:` URL of an
 * allowed type, or a relative one, its scheme read as a browser reads it.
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
