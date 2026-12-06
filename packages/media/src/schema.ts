import { blockWidthAttrs } from "@editor-components/core";
import type { AttributeSpec } from "prosemirror-model";

/**
 * Where a media block sits: in the text column against one side, in the middle, or across the
 * column's whole width (`full`); or on a page, past the column: `wide`, as wide as the page's wide
 * blocks, or `page`, across the page to its edges. Outside a page those two are the column's width.
 */
export type MediaAlign = "left" | "center" | "right" | "full" | "wide" | "page";

export const MEDIA_ALIGNS: readonly MediaAlign[] = ["left", "center", "right", "full", "wide", "page"];

/** Whether an alignment spans a width (the column's, or past it) rather than taking the block's own. */
export const spansWidth = (align: unknown): boolean => align === "full" || align === "wide" || align === "page";

/** `data-layout` for an alignment past the text column (`wide`, `page`), which a page's grid reads; nothing for the others. */
export const mediaLayoutAttrs = (align: MediaAlign): Record<string, string> => blockWidthAttrs(align === "wide" ? "wide" : align === "page" ? "full" : null);

const validateAlign = (value: unknown) => {
  if (!MEDIA_ALIGNS.includes(value as MediaAlign)) throw new RangeError(`Unknown media alignment: ${String(value)}`);
};

/** The attributes every media block has, as they are in its JSON. */
export interface MediaAttrs {
  /** Its width in CSS pixels, or `null` for its default width. */
  width: number | null;
  align: MediaAlign;
}

/** `width` and `align`, for a media block's `attrs`: `attrs: { src: …, ...mediaAttrs }`. */
export const mediaAttrs: Record<keyof MediaAttrs, AttributeSpec> = {
  width: { default: null, validate: "number|null" },
  align: { default: "center", validate: validateAlign },
};

/** An alignment from a `data-align` attribute, or `center`. */
export const alignOf = (dom: Element): MediaAlign => {
  const align = dom.getAttribute("data-align") as MediaAlign | null;
  return align && MEDIA_ALIGNS.includes(align) ? align : "center";
};

/** A positive number from an attribute, or `null`. */
export const sizeOf = (value: string | null): number | null => {
  const n = value === null ? Number.NaN : Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};
