import { defineNodes, union } from "@editor-components/core";
import { blockTypes } from "@editor-components/extensions/block-types";
import { defineBlockWidth } from "@editor-components/extensions/block-width";
import { insertMedia } from "./commands";
import type { DOMOutputSpec, Node, NodeSpec } from "prosemirror-model";
import { defineMediaBlock, isFileURL, isSafeMediaSrc } from "./blocks";
import type { MediaFileOptions } from "./spec";
import { measureVideo } from "./measure";
import {
  htmlSize,
  type MediaAttrs,
  type MediaWidth,
  mediaAttrs,
  mediaAttrsOf,
  mediaFigureAttrs,
  optionalTextAttr,
  parseMediaFigure,
  parseMediaWidth,
  textAttr,
  parseUpload,
  uploadAttrs,
  uploadDOMAttrs,
} from "./schema";

/** A video's attributes, as they are in its JSON. */
export interface VideoAttrs extends MediaAttrs {
  /** The video file's address; empty while the block waits for one. */
  src: string;
  /** A picture shown before it plays, or `null` for its first frame. */
  poster: string | null;
  title: string | null;
  /** Its width in CSS pixels or as a share of the column (`"100%"` fills it), or `null` for its natural width (never wider than the column). */
  width: MediaWidth;
  /** The id of the upload filling it in, while one is under way. */
  upload: string | null;
}

/** A video block's attributes, typed. */
export const videoAttrsOf = (node: Node): VideoAttrs => ({
  ...mediaAttrsOf(node),
  src: textAttr(node, "src"),
  poster: optionalTextAttr(node, "poster"),
  title: optionalTextAttr(node, "title"),
  upload: optionalTextAttr(node, "upload"),
});

/** A link to a video file, by its extension (`.mp4`, `.webm`, `.mov`…), or a `data:video` URL. */
const isVideoURL = (text: string): boolean => isFileURL(text, "video", ["mp4", "m4v", "webm", "ogv", "ogg", "mov"]) && isSafeMediaSrc(text, "video");

const safe = (value: string | null | undefined, kind = "video") => (value && isSafeMediaSrc(value, kind) ? value.trim() : null);

/** The source of a `<video>`: its `src`, or its first `<source>`'s. */
const srcOf = (video: Element) => safe(video.getAttribute("src")) ?? safe(video.querySelector("source[src]")?.getAttribute("src"));

const videoAttrs = (video: Element) => ({
  src: srcOf(video) ?? "",
  // A poster is a picture: a `data:` one is an image.
  poster: safe(video.getAttribute("poster"), "image"),
  title: video.getAttribute("title"),
  width: parseMediaWidth(video.getAttribute("width") ?? /(?:^|;)\s*width:\s*([\d.]+%)/.exec(video.getAttribute("style") ?? "")?.[1] ?? null),
});

/**
 * A video on its own line, with an optional caption: `<figure data-node="video"><video controls>
 * <figcaption>…</figcaption></figure>`. The caption is the node's inline content. `src` is empty
 * while the block waits for a video. A bare `<video>` reads as one too.
 */
export const videoNode: NodeSpec = {
  group: "block",
  content: "inline*",
  marks: "_",
  // The caption stays inside: Backspace at its start never joins it to the block above.
  isolating: true,
  defining: true,
  selectable: true,
  draggable: true,
  attrs: {
    src: { default: "", validate: "string" },
    poster: { default: null, validate: "string|null" },
    title: { default: null, validate: "string|null" },
    ...mediaAttrs,
    ...uploadAttrs,
  },
  parseDOM: [
    {
      tag: "figure[data-node=video]",
      getAttrs: (dom) => {
        const video = dom.querySelector("video");
        return { ...(video ? videoAttrs(video) : { src: "" }), ...parseMediaFigure(dom), ...parseUpload(dom) };
      },
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
    {
      tag: "video",
      getAttrs: (dom) => (srcOf(dom) ? videoAttrs(dom) : false),
    },
  ],
  toDOM: (node): DOMOutputSpec => {
    const attrs = videoAttrsOf(node);
    const { src, poster, title, width, aspectRatio } = attrs;
    const video: Record<string, string> = { controls: "", preload: "metadata", playsinline: "" };
    if (isSafeMediaSrc(src, "video")) video.src = src;
    if (poster && isSafeMediaSrc(poster, "image")) video.poster = poster;
    if (title) video.title = title;
    Object.assign(video, htmlSize(width, aspectRatio));
    return ["figure", { "data-node": "video", ...mediaFigureAttrs(attrs), ...uploadDOMAttrs(node) }, ["video", video], ["figcaption", 0]];
  },
};

/** Videos: `video`, a video file in the browser's own player, with an optional caption, a width and an alignment. */
export function defineVideo({ upload, accept = (file) => file.type.startsWith("video/"), naturalWidth }: MediaFileOptions = {}) {
  return union(
    defineNodes({ video: videoNode }),
    // On a page, past the text column: `layout` `wide` or `full`, as code blocks and columns have.
    defineBlockWidth({ type: "video" }),
    defineMediaBlock({
      name: "video",
      upload,
      accept,
      naturalWidth,
      measure: measureVideo,
      link: (url) => (isVideoURL(url) ? { src: url.trim() } : null),
      claimLinks: true,
      fileURL: isVideoURL,
    }),
    blockTypes.of({
      id: "video",
      title: "Video",
      description: "Upload a video, or link to one.",
      group: "media",
      keywords: ["movie", "film", "clip", "mp4", "player"],
      icon: "videoEmbed",
      node: "video",
      insert: insertMedia("video"),
    }),
  );
}
