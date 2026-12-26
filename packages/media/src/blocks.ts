import {
  type Command,
  deleteBackward,
  enter,
  type Extension,
  keymap,
  nodeParts,
  plugin,
  Prec,
  pasteOneLine,
  insertParagraph,
  fileDropHandler,
  filePasteHandler,
} from "@editor-components/core";
import { link } from "@editor-components/extensions/link";
import { type EditorState, Plugin, NodeSelection } from "prosemirror-state";
import { isCopiedImage, pasteMediaURL } from "./paste";
import { measureMedia } from "./measure";
import { mediaPlugin } from "./media-view";
import { uploadMedia, replaceMedia, retryMediaUpload } from "./upload";
import { mediaPicker } from "./picker";
import {
  isMedia,
  type MediaBlockSpec,
  mediaBlockFacet,
  specFor,
  mediaAttrs,
  mediaAttrsOf,
  mediaFigureAttrs,
  parseMediaAlign,
  parseMediaFigure,
  parseMediaSize,
  parseMediaWidth,
  uploadAttrs,
} from "./schema";
import {
  insertMedia,
  placeMedia,
  setMediaAttrs,
  setMediaAlign,
  setMediaLink,
  removeMedia,
  removeMediaAt,
  editMediaCaption,
  editMediaCaptionAt,
  toggleMediaCaption,
  openMediaPicker,
  openMediaPickerAt,
  closeMediaPicker,
  captionedBlockKeys,
} from "./commands";
import type { DOMOutputSpec, Node } from "prosemirror-model";

/**
 * The keys around media blocks (those that pass `test`): the captioned blocks' keys, ⌘⌥M to the
 * caption and back, and Escape to close the picker.
 */
function mediaKeys(test: (node: Node) => boolean): { keys: Record<string, Command>; enter: Command; backspace: Command } {
  const { Enter, Backspace, ...arrows } = captionedBlockKeys(test);
  const enterOnBlock: Command = (state, dispatch) => {
    const { selection } = state;
    return selection instanceof NodeSelection && test(selection.node) && insertParagraph(selection.to)(state, dispatch);
  };
  return {
    keys: { ...arrows, Escape: closeMediaPicker, "Mod-Alt-m": toggleMediaCaption },
    // Enter and Backspace go through core's `enter` and `deleteBackward`, as handlers.
    enter: (state, dispatch, view) => Enter(state, dispatch, view) || enterOnBlock(state, dispatch),
    backspace: Backspace,
  };
}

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
const mediaFiles: Extension = [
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
];

/** The keys around the media blocks of `state`'s editor. */
const keysIn = (state: EditorState): { enter: Command; backspace: Command } => mediaKeys((node) => isMedia(state, node));

/** What every editor with media blocks has once, whichever blocks it has: the shared plugin, keys and file handlers. */
const mediaBase: Extension =
  // Above the base keys, so Enter in a caption and the arrows around a block come here first.
  Prec.high([
    plugin.compute([], () => mediaPlugin()),
    measureMedia,
    keymap.compute([mediaBlockFacet], (ctx) => {
      const names = new Set(ctx.facet(mediaBlockFacet).map((spec) => spec.name));
      return mediaKeys((node) => names.has(node.type.name)).keys;
    }),
    mediaFiles,
    plugin.of(
      new Plugin({ props: { handlePaste: (view, _event, slice) => isMedia(view.state, view.state.selection.$from.parent) && pasteOneLine(view, slice) } }),
    ),
    enter.handler.of((state, dispatch, view) => keysIn(state).enter(state, dispatch, view)),
    deleteBackward.handler.of((state, dispatch, view) => keysIn(state).backspace(state, dispatch, view)),
  ]);

/**
 * Make `name` a media block. Added once per node type; the shared plugin and keys come once, with
 * whichever is first. A block that takes files (`accept`) has `uploadAttrs` among its attributes.
 * Its caption (`mediaBlock.caption` in its `toDOM`) takes what `nodeAttributes` give `media-caption`.
 */
export const mediaBlock = (spec: MediaBlockSpec): Extension => [
  mediaBlockFacet.of(spec),
  nodeParts(spec.name, [...(spec.parts ?? []), "media-caption"]),
  mediaBase,
];

/** A media block's caption in its `toDOM`, after what it shows: `["figure", attrs, ["img", img], mediaBlock.caption]`. */
mediaBlock.caption = ["figcaption", { "data-slot": "media-caption" }, 0] as const satisfies DOMOutputSpec;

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

/**
 * A media block of type `name`, selected, in place of an empty line or after the block the selection
 * ends in, with a line kept below it to write on. Without a source it waits for one, its picker
 * open: the `/` menu's "Image" is `mediaBlock.insert("image")`.
 */
mediaBlock.insert = insertMedia;

/**
 * Put `block` in place of `from`–`to` (nothing, for an insertion), selected, with a line kept below
 * it to write on when it ends what it is in (the page, a column, a list item). What every media block
 * goes in by: `mediaBlock.insert`, a pasted link, an embed made from a link.
 */
mediaBlock.place = placeMedia;

/**
 * Change some of a media block's attributes (its `width`, `align`, `alt`…), the selected block's
 * by default; it stays selected if it was. Attributes it doesn't have, and `undefined` ones, are left.
 * `name` limits it to one kind of block, and types `attrs` as that kind's: `mediaBlock.setAttrs({ alt }, { pos, name: "image" })`.
 * Fails when the block has every one already.
 */
mediaBlock.setAttrs = setMediaAttrs;

/** Align a media block narrower than its column, the selected one by default: `start`, `center` or `end`. */
mediaBlock.setAlign = setMediaAlign;

/**
 * Give a media block (the one whose picker is open, else the selected one) a link as its source, from its picker, with any
 * other attributes (`{ attrs: { alt } }`), and close the picker. A link the block doesn't take but another
 * claims turns it into that block, keeping its caption, width and alignment. A link in place of an
 * upload stops the upload. Fails, changing nothing, when no block takes the link.
 */
mediaBlock.setLink = setMediaLink;

/** Remove the selected media block, the cursor going to the nearest line. */
mediaBlock.remove = removeMedia;

/** Remove the media block at `pos`, as `mediaBlock.remove` does the selected one. */
mediaBlock.removeAt = removeMediaAt;

/** Put the cursor at the end of the selected media block's caption, which shows while it is there. */
mediaBlock.editCaption = editMediaCaption;

/** Put the cursor at the end of the caption of the media block at `pos`. */
mediaBlock.editCaptionAt = editMediaCaptionAt;

/**
 * ⌘⌥M: from a selected media block to the end of its caption; from the caption back to the block.
 * An empty caption hides again once the cursor leaves it.
 */
mediaBlock.toggleCaption = toggleMediaCaption;

/** Open the selected media block's picker: to give it a source, or another one. */
mediaBlock.openPicker = openMediaPicker;

/** Open the picker of the media block at `pos`, selecting it. */
mediaBlock.openPickerAt = openMediaPickerAt;

/** Close the media picker. Fails when none is open, so Escape goes on to others. */
mediaBlock.closePicker = closeMediaPicker;

/**
 * The media picker as a popup at its block, for the blocks of `kind` (every media block by
 * default): `usePopup(mediaBlock.picker("image"))` in React. Its `target` is the block's `pos`,
 * `type`, `src`, `replacing` and `alt`; `mediaBlock.setLink(url, { pos })` and
 * `mediaBlock.replace(view, file, pos)` give it its source, closing the picker.
 */
mediaBlock.picker = mediaPicker;

/**
 * Upload files and put each in as the media block that takes it (an image file as an image, a
 * video as a video, any other file as a file block), where they were dropped or pasted (`pos`), or
 * at the selection. Each block shows its file while it uploads. Resolves, when every upload has
 * finished, with whether any file was taken.
 */
mediaBlock.upload = uploadMedia;

/**
 * Upload a file as the source of the media block at `pos` (the selected one by default): its first
 * file, or one in place of its source. The block shows the file meanwhile and takes the file's
 * attributes (`fileAttrs`), and `attrs` with them (`{ alt }`); the new source and those attributes
 * are one undo step. A picker open on the block hands it the file: the block is selected and the
 * picker closes. Resolves with whether the source is in.
 */
mediaBlock.replace = replaceMedia;

/** Upload again the file that failed to upload into the media block at `pos` (the selected one by default). Resolves with whether it uploaded. */
mediaBlock.retryUpload = retryMediaUpload;

/**
 * Put a link pasted alone on an empty line into the block that takes it, a media block of its file
 * or one that takes links, returning whether one did.
 */
mediaBlock.pasteURL = pasteMediaURL;

/* What the media blocks' Markdown rules share. */

/** An alignment other than the default, which is left out. */
export const alignOf = (align: string) => (align === "center" ? null : align);

/** An address with no scheme (relative), or one a media block may load as `kind`. */
export const safeSrc = (src: string | undefined, kind?: string) => (src && (!/^[a-z][a-z\d+.-]*:/i.test(src) || isSafeMediaSrc(src, kind)) ? src : "");
