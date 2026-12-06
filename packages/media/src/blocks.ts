import { defineFacet, definePlugin, type Extension, type Facet, facetValue, Priority, withPriority } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import type { EditorState, Plugin } from "prosemirror-state";
import { mediaPlugins } from "./plugin";

/**
 * A node type that is a media block: selected whole, with its caption as its inline content, a
 * picker for its source, and (with `upload`) files that become one. Add with `defineMediaBlock`.
 */
export interface MediaBlockSpec {
  /** The node's name: `"image_block"`. */
  name: string;
  /** The attribute that holds its source, empty while it waits for one. Default `"src"`. */
  source?: string;
  /** Which files it takes, when pasted, dropped or chosen. None without it. */
  accept?: (file: File) => boolean;
  /**
   * Turn a file into the URL the block keeps. Default: the app's (`defineMediaUpload`), else a
   * `data:` URL.
   */
  upload?: (file: File) => Promise<string>;
  /**
   * The attributes a block takes from its file before it uploads (its name, size and type). With
   * it, a pasted or dropped file's block goes in at once and shows the upload (`data-media-uploading`
   * and `data-media-progress`), and a failed one stays, marked `data-media-failed`, for Retry.
   * Without it, a placeholder shows where the block will go, and a failed file leaves nothing.
   */
  fileAttrs?: (file: File) => Record<string, unknown>;
  /** What a block says while its file uploads, for screen readers. */
  uploadingLabel?: string;
  /** The attributes for a link given in its picker, or null when it doesn't take the link. */
  link?: (url: string, state: EditorState) => Record<string, unknown> | null;
  /**
   * Links other media blocks turn down come here: a video file given to an embed becomes a video,
   * a YouTube link given to a video becomes an embed. Off by default.
   */
  claimLinks?: boolean;
}

/** The media blocks an editor has. `defineMediaBlock` adds to it, and brings the shared plugin and keys once. */
export const mediaBlocks: Facet<MediaBlockSpec> = defineFacet<MediaBlockSpec>({
  static: true,
  name: "mediaBlocks",
  // Above the base keys, so Enter in a caption and the arrows around a block come here first.
  enables: withPriority(
    definePlugin((ctx): Plugin[] => mediaPlugins(ctx.facet(mediaBlocks))),
    Priority.high,
  ),
});

/** The spec of a media block's node type, or undefined when it isn't one. */
export function mediaSpec(state: EditorState, name: string): MediaBlockSpec | undefined {
  return facetValue(state, mediaBlocks).find((spec) => spec.name === name);
}

/** Whether a node is one of the editor's media blocks. */
export const isMedia = (state: EditorState, node: Node | null | undefined): node is Node => !!node && !!mediaSpec(state, node.type.name);

/** A media block's source: its `src` (or the spec's `source`), empty while it waits for one. */
export const mediaSource = (state: EditorState, node: Node): string => (node.attrs[mediaSpec(state, node.type.name)?.source ?? "src"] as string) ?? "";

/** Make `name` a media block. Added once per node type; the shared plugin and keys come with the first. */
export const defineMediaBlock = (spec: MediaBlockSpec): Extension<never, never> => mediaBlocks.of(spec);
