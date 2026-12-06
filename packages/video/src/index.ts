import { defineNodes, union } from "@editor-components/core";
import { defineMediaBlock, insertMedia } from "@editor-components/media";
import type { Command } from "prosemirror-state";
import { isSafeVideoSrc, type VideoAttrs, videoBlock } from "./schema";

export { isSafeVideoSrc, type VideoAttrs, videoBlock } from "./schema";

/** Options for `defineVideo`. */
export interface VideoOptions {
  /**
   * Turn a pasted, dropped or chosen file into the URL the video keeps. Default: the app's upload
   * for every media block (`defineMediaUpload`), else a `data:` URL, so the document holds the video
   * itself; store videos elsewhere, as they are large.
   */
  upload?: (file: File) => Promise<string>;
  /** Which files are videos to take. Default: any `video/*`. */
  accept?: (file: File) => boolean;
  /** What a video shows while its file uploads, for screen readers. Default "Uploading video". */
  uploadingLabel?: string;
}

/** A link to a video file, by its extension (`.mp4`, `.webm`, `.mov`…), or a `data:video` URL. */
export function isVideoURL(text: string): boolean {
  const url = text.trim();
  if (/\s/.test(url)) return false;
  if (/^data:video\/[\w.+-]+[;,]/i.test(url)) return true;
  return /^https?:\/\/\S+\.(?:mp4|m4v|webm|ogv|ogg|mov)(?:[?#]\S*)?$/i.test(url);
}

/**
 * A video block, selected, in place of an empty line or after the block the selection ends in.
 * With no `src` it waits for one, its picker open: the `/` menu's "Video".
 */
export const insertVideo = (attrs: Partial<VideoAttrs> = {}): Command => insertMedia("video", attrs);

/**
 * Videos: `video`, a video file on its own line in the browser's own player, with an optional
 * caption, a width and an alignment. Pasting or dropping video files uploads them
 * (`options.upload`); a link to a video file in its picker plays that file. A link to a video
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
    defineMediaBlock({
      name: "video",
      upload,
      accept,
      uploadingLabel,
      link: (url) => (isVideoURL(url) && isSafeVideoSrc(url) ? { src: url.trim() } : null),
      claimLinks: true,
    }),
  );
}
