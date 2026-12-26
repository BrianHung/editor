import { attrsReader, type Command, Facet, editorError } from "@editor-components/core";
import type { AttributeSpec, Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { MediaUploader } from "./uploader";

/**
 * Where a media block narrower than its column sits in it: against the side a line starts from,
 * in the middle, or against the side it ends at. Logical sides, so a right-to-left page mirrors them.
 * How wide the block is, is its `width`; past the column, on a page, its `layout` (`blockWidth`).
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

/** How an image, video or embed sits in its figure, as its `data-align` and `data-aspect-ratio`. */
export interface MediaFigureAttrs {
  align: MediaAlign;
  /**
   * Its width over its height, so it keeps its box before what it shows has loaded, or `null` when
   * that isn't known. Set from the file as it uploads, or from the picture when a link goes in.
   */
  aspectRatio: number | null;
}

/** The attributes every image, video and embed has, as they are in its JSON. */
export interface MediaAttrs extends MediaFigureAttrs {
  /** Its width in CSS pixels or as a share of the column (`"100%"`), or `null` for its default width. */
  width: MediaWidth;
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

export const mediaAttrs = {
  width: { default: null, validate: validWidth },
  align: { default: "center", validate: validAlign },
  aspectRatio: { default: null, validate: validAspectRatio },
} as const satisfies Record<keyof MediaAttrs, AttributeSpec>;

export const mediaAttrsOf: (node: Node) => MediaAttrs = attrsReader(mediaAttrs);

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

export const parseMediaSize = (value: string | null): number | null => {
  const n = value === null ? Number.NaN : Math.round(Number.parseFloat(value));
  return Number.isFinite(n) && n > 0 ? n : null;
};

export const parseMediaWidth = (value: string | null): MediaWidth => {
  const trimmed = value?.trim() ?? null;
  return isPercent(trimmed) ? trimmed : parseMediaSize(trimmed);
};

export const parseMediaAlign = (value: string | null): MediaAlign => (isMediaAlign(value) ? value : "center");

export function parseMediaFigure(dom: Element): MediaFigureAttrs {
  const ratio = Number.parseFloat(dom.getAttribute("data-aspect-ratio") ?? "");
  return { align: parseMediaAlign(dom.getAttribute("data-align")), aspectRatio: ratio > 0 ? ratio : null };
}

export const mediaFigureAttrs = ({ align, aspectRatio }: MediaFigureAttrs): Record<string, string> =>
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

/** What `MediaBlockSpec.measure` is given besides the source. */
export interface MediaMeasureOptions {
  /** The editor's own document, to load the source in. */
  ownerDocument: Document;
  /** Aborts when the measure is no longer wanted (the block or the editor went). */
  signal: AbortSignal;
}

/** A source's size in CSS pixels. */
export interface MediaSize {
  width: number;
  height: number;
}

/**
 * A node type that is a media block: selected whole, with its caption as its inline content, a
 * picker for its source, and (with `accept`) files that become one. Add with `mediaBlock`.
 */
export interface MediaBlockSpec extends MediaFileOptions {
  /** The node's name: `"image"`. */
  name: string;
  /** The attribute that holds its source, empty while it waits for one. Default `"src"`. */
  source?: string | undefined;
  /** The parts its `toDOM` draws besides the caption, by `data-slot` (`["media-image"]`), for `nodeParts`. */
  parts?: readonly string[] | undefined;
  /** The attributes a block takes from its file as it goes in (its name, size and type). */
  fileAttrs?: ((file: File) => Record<string, unknown>) | undefined;
  /**
   * How big a source is, loaded off the page: a file as it starts uploading, a link as it goes in.
   * The block stores the shape it gives as `aspectRatio` (and its width, when it has none, unless
   * `naturalWidth`), so it keeps its box before it loads. Only the peer that put the source in
   * measures it, in the editor's own document, and stops (answering null) when `signal` aborts:
   * the block or the editor went.
   */
  measure?: ((src: string, options: MediaMeasureOptions) => Promise<MediaSize | null>) | undefined;
  /** The attributes for a link given in its picker, or null when it doesn't take the link. */
  link?: ((url: string, state: EditorState) => Record<string, unknown> | null) | undefined;
  /**
   * Links other media blocks turn down come here: a video file given to an embed becomes a video,
   * a video site's page given to a video becomes an embed. Off by default.
   */
  claimLinks?: boolean | undefined;
  /**
   * Whether a link pasted alone on an empty line is the address of a file this block shows (an
   * image's, a video's): it becomes the block, with the link as its source. See `mediaBlock.pasteURL`.
   */
  fileURL?: ((url: string) => boolean) | undefined;
  /**
   * A link pasted alone on an empty line that no block's `fileURL` takes: put in what it becomes
   * (an embed, or a link a menu offers to turn into one) and return true, or return false to leave
   * it to the text. See `mediaBlock.pasteURL`.
   */
  pasteLink?: ((view: EditorView, url: string) => boolean) | undefined;
  /** Who serves a block's source, by name for people (`"Video Site"`), or null: the media toolbar's `provider`. */
  provider?: ((state: EditorState, node: Node) => string | null) | undefined;
  /**
   * The type the block at `pos` can be shown as instead (an embed as a `"bookmark"`) and the
   * command that turns it into one, or null: the media toolbar's `convertsTo` and `convert`.
   */
  convertsTo?: ((state: EditorState, node: Node, pos: number) => { type: string; command: Command } | null) | undefined;
}

/** The options `image`, `video` and `file` take for their files, `image({ upload })`, as a media block's spec does. */
export interface MediaFileOptions {
  /** Which files it takes, when pasted, dropped or chosen. None without it. */
  accept?: ((file: File) => boolean) | undefined;
  /** Where its files upload. Default: the app's (`mediaUpload`), else a `data:` URL. */
  upload?: MediaUploader | undefined;
  /**
   * Leave a block's `width` unset as its file goes in, so it shows at the file's own width, no wider
   * than its column, until someone resizes it. Off by default: the width the file measured at is
   * stored, so the block keeps that size wherever the document is shown.
   */
  naturalWidth?: boolean | undefined;
}

/** The media blocks an editor has: `mediaBlock` adds to it. */
export const mediaBlockFacet: Facet<MediaBlockSpec> = Facet.define<MediaBlockSpec>({ name: "mediaBlock" });

/** The spec of a media block's node type, or undefined when it isn't one. */
export function mediaSpec(state: EditorState, name: string): MediaBlockSpec | undefined {
  return mediaBlockFacet.get(state).find((spec) => spec.name === name);
}

/** Whether a node is one of the editor's media blocks. */
export const isMedia = (state: EditorState, node: Node | null | undefined): node is Node => !!node && !!mediaSpec(state, node.type.name);

/** A media block's source: its `src` (or the spec's `source`), empty while it waits for one. */
export const mediaSourceOf = (state: EditorState, node: Node): string => textAttr(node, mediaSpec(state, node.type.name)?.source ?? "src");

/** The first media block that takes a file. */
export const specFor = (state: EditorState, file: File): MediaBlockSpec | undefined => mediaBlockFacet.get(state).find((spec) => spec.accept?.(file));

/** How long a source may take to say its size before it is given up on. */
const TIMEOUT = 10_000;

/** Load `src` into an element off the page until it knows its size, or give up with null (also when `signal` aborts). */
function load<E extends HTMLImageElement | HTMLVideoElement>(
  element: E,
  event: string,
  size: (element: E) => MediaSize,
  src: string,
  signal: AbortSignal,
): Promise<MediaSize | null> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(null);
    const done = (value: MediaSize | null) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      element.removeAttribute("src");
      resolve(value && value.width > 0 && value.height > 0 ? value : null);
    };
    const abort = () => done(null);
    const timer = setTimeout(abort, TIMEOUT);
    signal.addEventListener("abort", abort, { once: true });
    element.addEventListener(event, () => done(size(element)), { once: true });
    element.addEventListener("error", abort, { once: true });
    element.src = src;
  });
}

/** A picture's natural size in CSS pixels, loaded in `document` (the editor's), or null when it doesn't load. */
export function measureImage(src: string, { ownerDocument, signal }: MediaMeasureOptions): Promise<MediaSize | null> {
  return load(ownerDocument.createElement("img"), "load", (img) => ({ width: img.naturalWidth, height: img.naturalHeight }), src, signal);
}

/** A video's frame size in CSS pixels, from its metadata loaded in `document`, or null when that doesn't load. */
export function measureVideo(src: string, { ownerDocument, signal }: MediaMeasureOptions): Promise<MediaSize | null> {
  const video = ownerDocument.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  return load(video, "loadedmetadata", (v) => ({ width: v.videoWidth, height: v.videoHeight }), src, signal);
}
