import { attrsReader, nodeSpecs, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { insertMedia } from "./commands";
import type { AttributeSpec, DOMOutputSpec, Node, NodeSpec } from "prosemirror-model";
import { mediaBlock, isFileURL, isSafeMediaSrc } from "./blocks";
import type { MediaFileOptions } from "./spec";
import { measureVideo } from "./measure";
import {
  htmlSize,
  type MediaAttrs,
  type MediaWidth,
  mediaAttrs,
  mediaFigureAttrs,
  parseMediaAlign,
  parseMediaFigure,
  parseMediaWidth,
  parseUpload,
  uploadAttrs,
  uploadDOMAttrs,
} from "./schema";
import { leafContainer, markdownRules, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";
import { alignOf, safeSrc } from "./markdown";

const videoAttrSpecs = {
  src: { default: "", validate: "string" },
  poster: { default: null, validate: "string|null" },
  title: { default: null, validate: "string|null" },
  ...mediaAttrs,
  ...uploadAttrs,
} as const satisfies Record<string, AttributeSpec>;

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
export const videoAttrsOf: (node: Node) => VideoAttrs = attrsReader(videoAttrSpecs);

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
  attrs: videoAttrSpecs,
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
export function video({ upload, accept = (file) => file.type.startsWith("video/"), naturalWidth }: MediaFileOptions = {}) {
  return union(
    nodeSpecs.of({ video: videoNode }),
    // On a page, past the text column: `layout` `wide` or `full`, as code blocks and columns have.
    blockWidth({ type: "video" }),
    mediaBlock({
      name: "video",
      upload,
      accept,
      naturalWidth,
      measure: measureVideo,
      link: (url) => (isVideoURL(url) ? { src: url.trim() } : null),
      claimLinks: true,
      fileURL: isVideoURL,
    }),
    blockType.of({
      id: "video",
      title: "Video",
      description: "Upload a video, or link to one.",
      group: "media",
      keywords: ["movie", "film", "clip", "mp4", "player"],
      icon: "videoEmbed",
      node: "video",
      insert: insertMedia("video"),
    }),
    video.markdown,
  );
}

/** Videos as a `:::video` container with their address, poster, title, width and alignment, and their caption. */
video.markdown = markdownRules.of({
  containers: { video: true },
  nodes: {
    video: (state, node) => {
      const { src, poster, title, width, align } = videoAttrsOf(node);
      writeContainer(state, node, "video", { src, poster, title, width, align: alignOf(align) }, (inner) => inner.renderInline(node));
    },
  },
  tokens: {
    container_video: {
      block: "video",
      getAttrs: (token) => {
        const { src, poster, title, width, align } = tokenAttrs(token);
        return {
          src: safeSrc(src, "video"),
          poster: safeSrc(poster, "image") || null,
          title: title ?? null,
          width: parseMediaWidth(width ?? null),
          align: parseMediaAlign(align ?? null),
        };
      },
    },
  },
  plugins: [leafContainer("video")],
});
