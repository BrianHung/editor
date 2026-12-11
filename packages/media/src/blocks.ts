import {
  deleteBackward,
  defineFacet,
  defineKeymap,
  definePlugin,
  enter,
  type Extension,
  type Facet,
  facetValue,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { defineFileDropHandler, defineFilePasteHandler } from "@editor-components/extensions/files";
import { isSafeURL } from "@editor-components/extensions/link";
import type { Node } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { mediaKeys } from "./keymap";
import { isCopiedImage } from "./paste";
import { measureMedia, mediaPlugin } from "./plugin";
import { textAttr } from "./schema";
import { specFor, uploadMedia } from "./upload";
import type { MediaUpload } from "./uploader";

/** A picture's or a player's size in CSS pixels, as it loads. */
export interface MediaSize {
  width: number;
  height: number;
}

/**
 * A node type that is a media block: selected whole, with its caption as its inline content, a
 * picker for its source, and (with `accept`) files that become one. Add with `defineMediaBlock`.
 */
export interface MediaBlockSpec {
  /** The node's name: `"image"`. */
  name: string;
  /** The attribute that holds its source, empty while it waits for one. Default `"src"`. */
  source?: string;
  /** Which files it takes, when pasted, dropped or chosen. None without it. */
  accept?: (file: File) => boolean;
  /** Where its files upload. Default: the app's (`defineMediaUpload`), else a `data:` URL. */
  upload?: MediaUpload;
  /** The attributes a block takes from its file as it goes in (its name, size and type). */
  fileAttrs?: (file: File) => Record<string, unknown>;
  /**
   * How big a source is, loaded off the page: a file as it starts uploading, a link as it goes in.
   * The block stores the shape it gives as `aspectRatio` (and its width, when it has none, unless
   * `naturalWidth`), so it keeps its box before it loads. Only the peer that put the source in
   * measures it, in the editor's own document.
   */
  measure?: (src: string, document: Document) => Promise<MediaSize | null>;
  /**
   * Leave a block's `width` unset as its file goes in, so it shows at the file's own width, no wider
   * than its column, until someone resizes it. Off by default: the width the file measured at is
   * stored, so the block keeps that size wherever the document is shown.
   */
  naturalWidth?: boolean;
  /** The attributes for a link given in its picker, or null when it doesn't take the link. */
  link?: (url: string, state: EditorState) => Record<string, unknown> | null;
  /**
   * Links other media blocks turn down come here: a video file given to an embed becomes a video,
   * a YouTube link given to a video becomes an embed. Off by default.
   */
  claimLinks?: boolean;
  /**
   * Whether a link pasted alone on an empty line is the address of a file this block shows (an
   * image's, a video's): it becomes the block, with the link as its source. See `pasteURL`.
   */
  fileURL?: (url: string) => boolean;
  /**
   * A link pasted alone on an empty line that no block's `fileURL` takes: put in what it becomes
   * (an embed, or a link a menu offers to turn into one) and return true, or return false to leave
   * it to the text. See `pasteURL`.
   */
  pasteLink?: (view: EditorView, url: string) => boolean;
}

/** The options `defineImage`, `defineVideo` and `defineFile` take for their files: `defineImage({ upload })`. */
export type MediaFileOptions = Pick<MediaBlockSpec, "upload" | "accept" | "naturalWidth">;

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

/**
 * Whether a media block may load or link to `src`: a relative address, `http(s)`, `blob:`, or a
 * `data:` URL. With a `kind` (`"image"`, `"video"`), only a `data:` URL of that kind; without one (a
 * file's link), one of any type that doesn't run as a page (no HTML, SVG, XML or script). Anything
 * else, such as `javascript:`, is dropped. Core's `isSafeURL` reads it.
 */
export const isSafeMediaSrc = (src: string, kind?: string): boolean =>
  isSafeURL(src, { schemes: MEDIA_SCHEMES, data: kind ? [`${kind}/`] : (type) => !ACTIVE.test(type) });

/**
 * Files pasted or dropped that a media block takes: each uploads into a new block. A copied web
 * image comes with its HTML too: keep its URL (the HTML's) rather than upload a copy.
 */
const mediaFiles: Extension<never, never> = union(
  defineFilePasteHandler(({ view, event, files }) => {
    if (event.clipboardData && isCopiedImage(event.clipboardData)) return false;
    const taken = files.filter((file) => specFor(view.state, file));
    if (taken.length) void uploadMedia(view, taken);
    return !!taken.length;
  }),
  defineFileDropHandler(({ view, files, pos }) => {
    const taken = files.filter((file) => specFor(view.state, file));
    if (taken.length) void uploadMedia(view, taken, { pos });
    return !!taken.length;
  }),
);

/** The media blocks an editor has. `defineMediaBlock` adds to it, and brings the shared plugin and keys once. */
export const mediaBlocks: Facet<MediaBlockSpec> = defineFacet<MediaBlockSpec>({
  static: true,
  name: "mediaBlocks",
  // Above the base keys, so Enter in a caption and the arrows around a block come here first.
  enables: withPriority(
    union(
      definePlugin(() => mediaPlugin()),
      measureMedia,
      defineKeymap((ctx) => {
        const names = new Set(ctx.facet(mediaBlocks).map((spec) => spec.name));
        return mediaKeys((node) => names.has(node.type.name)).keys;
      }),
      mediaFiles,
      enter.handler((state, dispatch, view) => keysIn(state).enter(state, dispatch, view)),
      deleteBackward.handler((state, dispatch, view) => keysIn(state).backspace(state, dispatch, view)),
    ),
    Priority.high,
  ),
});

/** The keys around the media blocks of `state`'s editor. */
const keysIn = (state: EditorState): { enter: Command; backspace: Command } => mediaKeys((node) => isMedia(state, node));

/** The spec of a media block's node type, or undefined when it isn't one. */
export function mediaSpec(state: EditorState, name: string): MediaBlockSpec | undefined {
  return facetValue(state, mediaBlocks).find((spec) => spec.name === name);
}

/** Whether a node is one of the editor's media blocks. */
export const isMedia = (state: EditorState, node: Node | null | undefined): node is Node => !!node && !!mediaSpec(state, node.type.name);

/** A media block's source: its `src` (or the spec's `source`), empty while it waits for one. */
export const mediaSourceOf = (state: EditorState, node: Node): string => textAttr(node, mediaSpec(state, node.type.name)?.source ?? "src");

/**
 * Make `name` a media block. Added once per node type; the shared plugin and keys come with the
 * first. A block that takes files (`accept`) has `uploadAttrs` among its attributes.
 */
export const defineMediaBlock = (spec: MediaBlockSpec): Extension<never, never> => mediaBlocks.of(spec);
