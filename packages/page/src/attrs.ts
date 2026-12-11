// The page's settings and their defaults, shared by the root entry and, through `#internal`, the
// Markdown rules.

/** The typeface a page's text is set in. */
export type PageFont = "default" | "serif" | "mono";

/** Every `PageFont`, in the order a menu offers them. */
export const PAGE_FONTS: readonly PageFont[] = ["default", "serif", "mono"];

/**
 * A page's own settings, kept as the `doc` node's attributes, so they travel with the document's
 * JSON, merge as one value each in collaboration, and undo like any edit.
 */
export interface PageAttrs {
  /** The text column takes the page's whole width, less its gutters. */
  fullWidth: boolean;
  /** The cover image's URL, across the top of the page; `null` for none. */
  cover: string | null;
  /** Which part of a cover taller than its band shows: 0 is its top, 100 its bottom. */
  coverPosition: number;
  /** The page's icon: an emoji, or an image's URL; `null` for none. */
  icon: string | null;
  /** The typeface of the page's text and title. */
  font: PageFont;
  /** The text is set a size smaller. */
  smallText: boolean;
}

/** Each setting's value on a new page. */
export const DEFAULT_PAGE_ATTRS: Readonly<PageAttrs> = { fullWidth: false, cover: null, coverPosition: 50, icon: null, font: "default", smallText: false };

/** The settings' names, in `DEFAULT_PAGE_ATTRS`'s order. */
export const PAGE_ATTR_NAMES: readonly (keyof PageAttrs)[] = ["fullWidth", "cover", "coverPosition", "icon", "font", "smallText"];

/** Whether `value` is one the setting `name` can take. */
export function isPageAttr(name: keyof PageAttrs, value: unknown): boolean {
  switch (name) {
    case "fullWidth":
    case "smallText":
      return typeof value === "boolean";
    case "cover":
    case "icon":
      return value === null || typeof value === "string";
    case "coverPosition":
      return typeof value === "number" && value >= 0 && value <= 100;
    case "font":
      return PAGE_FONTS.some((font) => font === value);
  }
}
