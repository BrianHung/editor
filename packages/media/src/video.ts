import { nodeSpecs, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { insertMedia } from "./commands";
import { mediaBlock, isFileURL, isSafeMediaSrc } from "./blocks";
import type { MediaFileOptions } from "./spec";
import { measureVideo } from "./measure";
import { parseMediaAlign, parseMediaWidth } from "./schema";
import { leafContainer, markdownRules, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";
import { alignOf, safeSrc } from "./markdown";
import { videoAttrsOf, videoNode } from "./video-schema";

/** A link to a video file, by its extension (`.mp4`, `.webm`, `.mov`…), or a `data:video` URL. */
const isVideoURL = (text: string): boolean => isFileURL(text, "video", ["mp4", "m4v", "webm", "ogv", "ogg", "mov"]) && isSafeMediaSrc(text, "video");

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
