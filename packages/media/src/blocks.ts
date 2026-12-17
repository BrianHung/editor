import { type Command, deleteBackward, enter, type Extension, keymap, plugins, Prec, union } from "@editor-components/core";
import { pasteOneLine } from "@editor-components/core/internal";

import { fileDropHandler, filePasteHandler } from "@editor-components/extensions/files";
import { link } from "@editor-components/extensions/link";
import { type EditorState, Plugin } from "prosemirror-state";
import { mediaKeys } from "./keymap";
import { isCopiedImage } from "./paste";
import { measureMedia, mediaPlugin } from "./plugin";
import { isMedia, type MediaBlockSpec, mediaBlocks, specFor } from "./spec";
import { uploadMedia } from "./upload";
import { mediaAttrs, mediaAttrsOf, mediaFigureAttrs, parseMediaAlign, parseMediaFigure, parseMediaSize, parseMediaWidth, uploadAttrs } from "./schema";

/**
 * Whether `text` is a lone link to a file of this kind: an `http(s)` URL ending in one of
 * `extensions`, or a `data:` URL of the `kind` (`"image"`, `"video"`).
 */
export function isFileURL(text: string, kind: string, extensions: readonly string[]): boolean {
  const url = text.trim();
  if (/\s/.test(url)) return false;
  if (new RegExp(`^data:${kind}/[\\w.+-]+[;,]`, "i").test(url)) return true;
  return new RegExp(`^https?://\\S+\\.(?:${extensions.join("|")})(?:[?#]\\S*)?$`, "i").test(url);
}

const MEDIA_SCHEMES = ["http", "https", "blob"];

/** `data:` types a browser runs as a page or a script, which a download link never takes. */
const ACTIVE = /^(?:text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/xml|application\/xml|[\w.+-]+\/(?:x-)?(?:java|ecma)script)$/;

export const isSafeMediaSrc = (src: string, kind?: string): boolean =>
  link.isSafeURL(src, { schemes: MEDIA_SCHEMES, data: kind ? [`${kind}/`] : (type) => !ACTIVE.test(type) });

/**
 * Files pasted or dropped that a media block takes: each uploads into a new block. A copied web
 * image comes with its HTML too: keep its URL (the HTML's) rather than upload a copy.
 */
const mediaFiles: Extension = union(
  filePasteHandler.of(({ view, event, files }) => {
    if (event.clipboardData && isCopiedImage(event.clipboardData)) return false;
    const taken = files.filter((file) => specFor(view.state, file));
    if (taken.length) void uploadMedia(view, taken);
    return !!taken.length;
  }),
  fileDropHandler.of(({ view, files, pos }) => {
    const taken = files.filter((file) => specFor(view.state, file));
    if (taken.length) void uploadMedia(view, taken, { pos });
    return !!taken.length;
  }),
);

/** The keys around the media blocks of `state`'s editor. */
const keysIn = (state: EditorState): { enter: Command; backspace: Command } => mediaKeys((node) => isMedia(state, node));

/** What every editor with media blocks has once, whichever blocks it has: the shared plugin, keys and file handlers. */
const mediaBase: Extension =
  // Above the base keys, so Enter in a caption and the arrows around a block come here first.
  Prec.high(
    union(
      plugins.of(() => mediaPlugin()),
      measureMedia,
      keymap.compute([mediaBlocks], (ctx) => {
        const names = new Set(ctx.facet(mediaBlocks).map((spec) => spec.name));
        return mediaKeys((node) => names.has(node.type.name)).keys;
      }),
      mediaFiles,
      plugins.of(
        new Plugin({ props: { handlePaste: (view, _event, slice) => isMedia(view.state, view.state.selection.$from.parent) && pasteOneLine(view, slice) } }),
      ),
      enter.handler((state, dispatch, view) => keysIn(state).enter(state, dispatch, view)),
      deleteBackward.handler((state, dispatch, view) => keysIn(state).backspace(state, dispatch, view)),
    ),
  );

/**
 * Make `name` a media block. Added once per node type; the shared plugin and keys come once, with
 * whichever is first. A block that takes files (`accept`) has `uploadAttrs` among its attributes.
 */
export const mediaBlock = (spec: MediaBlockSpec): Extension => union(mediaBlocks.of(spec), mediaBase);

/** `width`, `align` and `aspectRatio`, for a media block's `attrs`: `attrs: { src: …, ...mediaAttrs }`. */
mediaBlock.attrs = mediaAttrs;

/** A media block's `width`, `align` and `aspectRatio`. */
mediaBlock.attrsOf = mediaAttrsOf;

/** A block's `align` and `aspectRatio` as its figure's `data-align` and `data-aspect-ratio`. */
mediaBlock.figureAttrs = mediaFigureAttrs;

/** An alignment from an attribute, or `"center"` for anything else. */
mediaBlock.parseAlign = parseMediaAlign;

/** A block's `align` and `aspectRatio` from its figure's `data-align` and `data-aspect-ratio`. */
mediaBlock.parseFigure = parseMediaFigure;

/** A positive number from an attribute, rounded to whole pixels, or `null`. */
mediaBlock.parseSize = parseMediaSize;

/** A width from an attribute: a percentage as it is (`"100%"`), else pixels, or `null`. */
mediaBlock.parseWidth = parseMediaWidth;

/** `upload` and `uploadName`, what a block keeps of an upload into it, so every peer sees it. */
mediaBlock.uploadAttrs = uploadAttrs;

/**
 * Whether a media block may load or link to `src`: a relative address, `http(s)`, `blob:`, or a
 * `data:` URL. With a `kind` (`"image"`, `"video"`), only a `data:` URL of that kind; without one (a
 * file's link), one of any type that doesn't run as a page (no HTML, SVG, XML or script). Anything
 * else, such as `javascript:`, is dropped. The link extension's `link.isSafeURL` reads it.
 */
mediaBlock.isSafeSrc = isSafeMediaSrc;
