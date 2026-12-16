import { defineFacet, type Facet, facetValue } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { textAttr } from "./schema";
import type { MediaUpload } from "./uploader";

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
 * picker for its source, and (with `accept`) files that become one. Add with `defineMediaBlock`.
 */
export interface MediaBlockSpec {
  /** The node's name: `"image"`. */
  name: string;
  /** The attribute that holds its source, empty while it waits for one. Default `"src"`. */
  source?: string | undefined;
  /** Which files it takes, when pasted, dropped or chosen. None without it. */
  accept?: ((file: File) => boolean) | undefined;
  /** Where its files upload. Default: the app's (`defineMediaUpload`), else a `data:` URL. */
  upload?: MediaUpload | undefined;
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
  /**
   * Leave a block's `width` unset as its file goes in, so it shows at the file's own width, no wider
   * than its column, until someone resizes it. Off by default: the width the file measured at is
   * stored, so the block keeps that size wherever the document is shown.
   */
  naturalWidth?: boolean | undefined;
  /** The attributes for a link given in its picker, or null when it doesn't take the link. */
  link?: ((url: string, state: EditorState) => Record<string, unknown> | null) | undefined;
  /**
   * Links other media blocks turn down come here: a video file given to an embed becomes a video,
   * a video site's page given to a video becomes an embed. Off by default.
   */
  claimLinks?: boolean | undefined;
  /**
   * Whether a link pasted alone on an empty line is the address of a file this block shows (an
   * image's, a video's): it becomes the block, with the link as its source. See `pasteMediaURL`.
   */
  fileURL?: ((url: string) => boolean) | undefined;
  /**
   * A link pasted alone on an empty line that no block's `fileURL` takes: put in what it becomes
   * (an embed, or a link a menu offers to turn into one) and return true, or return false to leave
   * it to the text. See `pasteMediaURL`.
   */
  pasteLink?: ((view: EditorView, url: string) => boolean) | undefined;
}

/** The options `defineImage`, `defineVideo` and `defineFile` take for their files: `defineImage({ upload })`. */
export type MediaFileOptions = Pick<MediaBlockSpec, "upload" | "accept" | "naturalWidth">;

/** The media blocks an editor has: `defineMediaBlock` adds to it. */
export const mediaBlocks: Facet<MediaBlockSpec> = defineFacet<MediaBlockSpec>({ name: "mediaBlocks" });

/** The spec of a media block's node type, or undefined when it isn't one. */
export function mediaSpec(state: EditorState, name: string): MediaBlockSpec | undefined {
  return facetValue(state, mediaBlocks).find((spec) => spec.name === name);
}

/** Whether a node is one of the editor's media blocks. */
export const isMedia = (state: EditorState, node: Node | null | undefined): node is Node => !!node && !!mediaSpec(state, node.type.name);

/** A media block's source: its `src` (or the spec's `source`), empty while it waits for one. */
export const mediaSourceOf = (state: EditorState, node: Node): string => textAttr(node, mediaSpec(state, node.type.name)?.source ?? "src");

/** The first media block that takes a file. */
export const specFor = (state: EditorState, file: File): MediaBlockSpec | undefined => facetValue(state, mediaBlocks).find((spec) => spec.accept?.(file));
