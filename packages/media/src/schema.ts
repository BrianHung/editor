import type { AttributeSpec, Node } from "prosemirror-model";

/**
 * Where a media block narrower than its column sits in it: against the side a line starts from,
 * in the middle, or against the side it ends at. Logical sides, so a right-to-left page mirrors them.
 * How wide the block is, is its `width`; past the column, on a page, its `layout` (`defineBlockWidth`).
 */
export type MediaAlign = "start" | "center" | "end";

export const MEDIA_ALIGNS: readonly MediaAlign[] = ["start", "center", "end"];

const isMediaAlign = (value: unknown): value is MediaAlign => value === "start" || value === "center" || value === "end";

/** A media block's width: CSS pixels, a share of its column (`"100%"` fills it), or `null` for its default. */
export type MediaWidth = number | `${number}%` | null;

const isPercent = (value: unknown): value is `${number}%` => typeof value === "string" && /^\d+(\.\d+)?%$/.test(value) && Number.parseFloat(value) > 0;
const isPositive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const isMediaWidth = (value: unknown): value is MediaWidth => value === null || isPositive(value) || isPercent(value);

/*
 * Attributes read from a node, typed. ProseMirror keeps them as `any`; the schema's `validate` keeps
 * them the shape these return, and a node without one (another type) gets its default.
 */

/** A string attribute, or `""`. */
export const textAttr = (node: Node, name: string): string => {
  const value = node.attrs[name];
  return typeof value === "string" ? value : "";
};

/** A string attribute that may be `null`. */
export const optionalTextAttr = (node: Node, name: string): string | null => {
  const value = node.attrs[name];
  return typeof value === "string" ? value : null;
};

/** A number attribute that may be `null`. */
export const optionalNumberAttr = (node: Node, name: string): number | null => {
  const value = node.attrs[name];
  return typeof value === "number" ? value : null;
};

/** Whether a block's `width` and `layout` make it span its column, or past it, rather than take a width of its own. */
export const spansWidth = (attrs: { width?: unknown; layout?: unknown }): boolean =>
  attrs.width === "100%" || attrs.layout === "wide" || attrs.layout === "full";

/** A width as a CSS length: pixels, or the percentage as it is. */
export const mediaWidthCSS = (width: MediaWidth): string | null => (width === null ? null : typeof width === "number" ? `${width}px` : width);

/** The attributes every image, video and embed has, as they are in its JSON. */
export interface MediaAttrs {
  /** Its width in CSS pixels or as a share of the column (`"100%"`), or `null` for its default width. */
  width: MediaWidth;
  align: MediaAlign;
  /**
   * Its width over its height, so it keeps its box before what it shows has loaded, or `null` when
   * that isn't known. Set from the file as it uploads, or from the picture when a link goes in.
   */
  aspectRatio: number | null;
}

/** A media block's `width`, `align` and `aspectRatio`. */
export const mediaAttrsOf = (node: Node): MediaAttrs => {
  const { width, align, aspectRatio } = node.attrs;
  return {
    width: isMediaWidth(width) ? width : null,
    align: isMediaAlign(align) ? align : "center",
    aspectRatio: isPositive(aspectRatio) ? aspectRatio : null,
  };
};

/** `width`, `align` and `aspectRatio`, for a media block's `attrs`: `attrs: { src: …, ...mediaAttrs }`. */
export const mediaAttrs: Record<keyof MediaAttrs, AttributeSpec> = {
  width: {
    default: null,
    validate: (value) => {
      if (!isMediaWidth(value)) throw new RangeError(`Unknown media width: ${String(value)}`);
    },
  },
  align: {
    default: "center",
    validate: (value) => {
      if (!isMediaAlign(value)) throw new RangeError(`Unknown media alignment: ${String(value)}`);
    },
  },
  aspectRatio: {
    default: null,
    validate: (value) => {
      if (value !== null && !isPositive(value)) throw new RangeError(`Unknown media aspect ratio: ${String(value)}`);
    },
  },
};

/**
 * What a block that takes files keeps of an upload into it, in the document, so every peer sees it
 * rather than an empty block. Only the peer that started the upload writes them:
 *
 * - `upload`: the upload's id from when the block goes in until its source does, or the block is
 *   removed: an upload that failed keeps it, for its uploader's Retry. Else `null`.
 * - `uploadName`: the file's name, which other peers show: "Uploading… photo.png".
 *
 * Whether the upload is still going isn't stored: it lives in the uploader's presence
 * (`defineUploadPresence`), which ends when the uploader does, so nothing writes to the document
 * while it runs.
 */
export const uploadAttrs: Record<"upload" | "uploadName", AttributeSpec> = {
  upload: { default: null, validate: "string|null" },
  uploadName: { default: null, validate: "string|null" },
};

/** A positive number from an attribute, rounded to whole pixels, or `null`. */
export const parseSize = (value: string | null): number | null => {
  const n = value === null ? Number.NaN : Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

/** A width from an attribute: a percentage as it is (`"100%"`), else pixels, or `null`. */
export const parseWidth = (value: string | null): MediaWidth => {
  const trimmed = value?.trim() ?? null;
  return isPercent(trimmed) ? trimmed : parseSize(trimmed);
};

/** An alignment from an attribute, or `"center"` for anything else. */
export const parseAlign = (value: string | null): MediaAlign => (isMediaAlign(value) ? value : "center");

/** A block's `align` and `aspectRatio` from its figure's `data-align` and `data-aspect-ratio`. */
export function parseMediaFigure(dom: Element): Pick<MediaAttrs, "align" | "aspectRatio"> {
  const ratio = Number.parseFloat(dom.getAttribute("data-aspect-ratio") ?? "");
  return { align: parseAlign(dom.getAttribute("data-align")), aspectRatio: ratio > 0 ? ratio : null };
}

/** A block's `align` and `aspectRatio` as its figure's `data-align` and `data-aspect-ratio`. */
export const mediaFigureAttrs = ({ align, aspectRatio }: Pick<MediaAttrs, "align" | "aspectRatio">): Record<string, string> =>
  aspectRatio ? { "data-align": align, "data-aspect-ratio": String(aspectRatio) } : { "data-align": align };

/**
 * A size in HTML: pixels as `width` (and `height`, from the shape, so a browser keeps the box before
 * the picture loads), a share of the column as a style.
 */
export function htmlSize(width: MediaWidth, aspectRatio: number | null): Record<string, string> {
  if (width === null) return {};
  if (typeof width !== "number") return { style: `width: ${width}` };
  return aspectRatio ? { width: String(width), height: String(Math.round(width / aspectRatio)) } : { width: String(width) };
}
