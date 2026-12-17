import { isSafeMediaSrc } from "./blocks";

/* What the media blocks' Markdown rules share. */

/** An alignment other than the default, which is left out. */
export const alignOf = (align: string) => (align === "center" ? null : align);

/** An address with no scheme (relative), or one a media block may load as `kind`. */
export const safeSrc = (src: string | undefined, kind?: string) => (src && (!/^[a-z][a-z\d+.-]*:/i.test(src) || isSafeMediaSrc(src, kind)) ? src : "");
