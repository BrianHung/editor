import type { BlockWidth } from "@editor-components/core";
import type { AttributeSpec } from "prosemirror-model";

/**
 * Where a media block narrower than its column sits in it: against the side a line starts from,
 * in the middle, or against the side it ends at. Logical sides, so a right-to-left page mirrors them.
 * How wide the block is, is its `width`; past the column, on a page, its `layout` (`defineBlockWidth`).
 */
export type MediaAlign = "start" | "center" | "end";

export const MEDIA_ALIGNS: readonly MediaAlign[] = ["start", "center", "end"];

/** A media block's width: CSS pixels, a share of its column (`"100%"` fills it), or `null` for its default. */
export type MediaWidth = number | `${number}%` | null;

const isPercent = (value: unknown): value is `${number}%` => typeof value === "string" && /^\d+(\.\d+)?%$/.test(value) && Number.parseFloat(value) > 0;

/** Whether a block's `width` and `layout` make it span its column, or past it, rather than take a width of its own. */
export const spansWidth = (attrs: { width?: unknown; layout?: unknown }): boolean =>
  attrs.width === "100%" || attrs.layout === "wide" || attrs.layout === "full";

/** A width as a CSS length: pixels, or the percentage as it is. */
export const mediaWidthCSS = (width: MediaWidth): string | null => (width === null ? null : typeof width === "number" ? `${width}px` : width);

const validateAlign = (value: unknown) => {
  if (!MEDIA_ALIGNS.includes(value as MediaAlign)) throw new RangeError(`Unknown media alignment: ${String(value)}`);
};
const validateWidth = (value: unknown) => {
  if (value !== null && !(typeof value === "number" && value > 0) && !isPercent(value)) throw new RangeError(`Unknown media width: ${String(value)}`);
};

/** The attributes every media block has, as they are in its JSON. */
export interface MediaAttrs {
  /** Its width in CSS pixels or as a share of the column (`"100%"`), or `null` for its default width. */
  width: MediaWidth;
  align: MediaAlign;
}

/** `width` and `align`, for a media block's `attrs`: `attrs: { src: …, ...mediaAttrs }`. */
export const mediaAttrs: Record<keyof MediaAttrs, AttributeSpec> = {
  width: { default: null, validate: validateWidth },
  align: { default: "center", validate: validateAlign },
};

/** Where a block sits, what an alignment saved by an earlier version becomes: its `align`, and a `width` or `layout` when it had one. */
export interface MediaPlacement {
  align: MediaAlign;
  width?: "100%";
  layout?: BlockWidth;
}

/**
 * An alignment as it is stored, new or old, as the block's placement. Earlier versions mixed size
 * into `align`: `left` and `right` are `start` and `end`; `full` is centered at `width: "100%"`;
 * `wide` and `page` are centered at `layout` `wide` and `full`. Anything else is `center`. For JSON
 * saved by an earlier version, map each media block's `align` through it before loading.
 */
export function mediaPlacement(align: unknown): MediaPlacement {
  switch (align) {
    case "start":
    case "left":
      return { align: "start" };
    case "end":
    case "right":
      return { align: "end" };
    case "full":
      return { align: "center", width: "100%" };
    case "wide":
      return { align: "center", layout: "wide" };
    case "page":
      return { align: "center", layout: "full" };
    default:
      return { align: "center" };
  }
}

/** A block's placement from its `data-align` attribute (an earlier version's too), or `center`. */
export const placementOf = (dom: Element): MediaPlacement => mediaPlacement(dom.getAttribute("data-align"));

/** A positive number from an attribute, or `null`. */
export const sizeOf = (value: string | null): number | null => {
  const n = value === null ? Number.NaN : Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

/** A width from an attribute: a percentage as it is (`"100%"`), else pixels, or `null`. */
export const widthOf = (value: string | null): MediaWidth => {
  const trimmed = value?.trim() ?? null;
  return isPercent(trimmed) ? trimmed : sizeOf(trimmed);
};
