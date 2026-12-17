import { attrsReader } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";
import type { AttributeSpec, Node } from "prosemirror-model";

/**
 * Where a media block narrower than its column sits in it: against the side a line starts from,
 * in the middle, or against the side it ends at. Logical sides, so a right-to-left page mirrors them.
 * How wide the block is, is its `width`; past the column, on a page, its `layout` (`defineBlockWidth`).
 */
export type MediaAlign = "start" | "center" | "end";

const isMediaAlign = (value: unknown): value is MediaAlign => value === "start" || value === "center" || value === "end";

/** A media block's width: CSS pixels, a share of its column (`"100%"` fills it), or `null` for its default. */
export type MediaWidth = number | `${number}%` | null;

const isPercent = (value: unknown): value is `${number}%` => typeof value === "string" && /^\d+(\.\d+)?%$/.test(value) && Number.parseFloat(value) > 0;
const isPositive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const isMediaWidth = (value: unknown): value is MediaWidth => value === null || isPositive(value) || isPercent(value);

/*
 * An attribute of a node of any type, which may not have it: a media block's source, named by its
 * spec, or the upload a block of any kind may hold. A node of a known type reads through its
 * `…AttrsOf` instead.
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

/* ProseMirror's `validate` for each, typed as an assertion, so `attrsReader` reads the type it allows. */

function validWidth(value: unknown): asserts value is MediaWidth {
  if (!isMediaWidth(value)) throw editorError("media/invalid-width", `Unknown media width: ${String(value)}`, { kind: RangeError });
}

function validAlign(value: unknown): asserts value is MediaAlign {
  if (!isMediaAlign(value)) throw editorError("media/invalid-align", `Unknown media alignment: ${String(value)}`, { kind: RangeError });
}

function validAspectRatio(value: unknown): asserts value is number | null {
  if (value !== null && !isPositive(value))
    throw editorError("media/invalid-aspect-ratio", `Unknown media aspect ratio: ${String(value)}`, { kind: RangeError });
}

/** `width`, `align` and `aspectRatio`, for a media block's `attrs`: `attrs: { src: …, ...mediaAttrs }`. */
export const mediaAttrs = {
  width: { default: null, validate: validWidth },
  align: { default: "center", validate: validAlign },
  aspectRatio: { default: null, validate: validAspectRatio },
} as const satisfies Record<keyof MediaAttrs, AttributeSpec>;

/** A media block's `width`, `align` and `aspectRatio`. */
export const mediaAttrsOf: (node: Node) => MediaAttrs = attrsReader(mediaAttrs);

/** `upload` and `uploadName`, what a block keeps of an upload into it, so every peer sees it. */
export const uploadAttrs = {
  upload: { default: null, validate: "string|null" },
  uploadName: { default: null, validate: "string|null" },
} as const satisfies Record<"upload" | "uploadName", AttributeSpec>;

const uploadAttrsOf = attrsReader(uploadAttrs);

/**
 * A block's upload as its element's `data-upload` and `data-upload-name`: the clipboard holds HTML,
 * so a copy of a block still uploading reads back as one, and takes the file when it lands.
 */
export function uploadDOMAttrs(node: Node): Record<string, string> {
  const { upload, uploadName } = uploadAttrsOf(node);
  if (upload === null) return {};
  return uploadName === null ? { "data-upload": upload } : { "data-upload": upload, "data-upload-name": uploadName };
}

/** A block's `upload` and `uploadName` from its element's `data-upload` and `data-upload-name`. */
export const parseUpload = (dom: Element) => ({ upload: dom.getAttribute("data-upload"), uploadName: dom.getAttribute("data-upload-name") });

/** A positive number from an attribute, rounded to whole pixels, or `null`. */
export const parseMediaSize = (value: string | null): number | null => {
  const n = value === null ? Number.NaN : Math.round(Number.parseFloat(value));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** A width from an attribute: a percentage as it is (`"100%"`), else pixels, or `null`. */
export const parseMediaWidth = (value: string | null): MediaWidth => {
  const trimmed = value?.trim() ?? null;
  return isPercent(trimmed) ? trimmed : parseMediaSize(trimmed);
};

/** An alignment from an attribute, or `"center"` for anything else. */
export const parseMediaAlign = (value: string | null): MediaAlign => (isMediaAlign(value) ? value : "center");

/** A block's `align` and `aspectRatio` from its figure's `data-align` and `data-aspect-ratio`. */
export function parseMediaFigure(dom: Element): Pick<MediaAttrs, "align" | "aspectRatio"> {
  const ratio = Number.parseFloat(dom.getAttribute("data-aspect-ratio") ?? "");
  return { align: parseMediaAlign(dom.getAttribute("data-align")), aspectRatio: ratio > 0 ? ratio : null };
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
