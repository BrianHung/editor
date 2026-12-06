import { defineBlockWidth, defineNodes, union } from "@editor-components/core";
import { defineMediaBlock, insertMedia, isFileURL, isSafeMediaSrc, type MediaFileOptions } from "@editor-components/media";
import type { Command } from "prosemirror-state";
import { type VideoAttrs, videoBlock } from "./schema";

export { type VideoAttrs, videoBlock } from "./schema";

/**
 * Options for `defineVideo`: where its files upload (default: the app's upload for every media
 * block, `defineMediaUpload`, else a `data:` URL; store videos elsewhere, as they are large), which
 * files it takes (default any `video/*`), and what it says while one uploads (default "Uploading video").
 */
export type VideoOptions = MediaFileOptions;

/** A link to a video file, by its extension (`.mp4`, `.webm`, `.mov`…), or a `data:video` URL. */
export const isVideoURL = (text: string): boolean => isFileURL(text, "video", ["mp4", "m4v", "webm", "ogv", "ogg", "mov"]);

/**
 * A video block, selected, in place of an empty line or after the block the selection ends in.
 * With no `src` it waits for one, its picker open: the `/` menu's "Video".
 */
export const insertVideo = (attrs: Partial<VideoAttrs> = {}): Command => insertMedia("video", attrs);

/**
 * Videos: `video`, a video file on its own line in the browser's own player, with an optional
 * caption, a width and an alignment. Pasting or dropping video files uploads them
 * (`options.upload`); a video file's address pasted on an empty line, or given to its picker, plays that file. A link to a video
 * site (YouTube, Vimeo, Loom) given to its picker makes an embed, when `defineEmbed` is there.
 * Arrows, Enter, Backspace and ⌘⌥M are what every media block shares, from
 * `@editor-components/media`.
 *
 * The node renders as a plain `<figure>` with a `<video controls>`. For resizing, the caption's
 * placeholder and the picker's button, add `defineVideoViews()` from `@editor-components/video/react`.
 */
export function defineVideo({ upload, accept = (file) => file.type.startsWith("video/"), uploadingLabel = "Uploading video" }: VideoOptions = {}) {
  return union(
    defineNodes({ video: videoBlock }),
    // On a page, past the text column: `layout` `wide` or `full`, as tables and code blocks have.
    defineBlockWidth({ type: "video" }),
    defineMediaBlock({
      name: "video",
      upload,
      accept,
      uploadingLabel,
      link: (url) => (isVideoURL(url) && isSafeMediaSrc(url, "video") ? { src: url.trim() } : null),
      claimLinks: true,
      fileURL: (url) => isVideoURL(url) && isSafeMediaSrc(url, "video"),
    }),
  );
}
