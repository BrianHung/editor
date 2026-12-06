import { isSafeMediaSrc, type MediaAttrs, type MediaWidth, mediaAttrs, placementOf, widthOf } from "@editor-components/media";
import type { DOMOutputSpec, NodeSpec } from "prosemirror-model";

/** A video block's attributes, as they are in its JSON. */
export interface VideoAttrs extends MediaAttrs {
  /** The video file's address; empty while the block waits for one. */
  src: string;
  /** A picture shown before it plays, or `null` for its first frame. */
  poster: string | null;
  title: string | null;
  /** Its width in CSS pixels or as a share of the column (`"100%"` fills it), or `null` for its natural width (never wider than the column). */
  width: MediaWidth;
}

const safe = (value: string | null | undefined, kind = "video") => (value && isSafeMediaSrc(value, kind) ? value.trim() : null);

/** The source of a `<video>`: its `src`, or its first `<source>`'s. */
const srcOf = (video: Element) => safe(video.getAttribute("src")) ?? safe(video.querySelector("source[src]")?.getAttribute("src"));

const videoAttrs = (video: Element) => ({
  src: srcOf(video) ?? "",
  // A poster is a picture: a `data:` one is an image.
  poster: safe(video.getAttribute("poster"), "image"),
  title: video.getAttribute("title"),
  width: widthOf(video.getAttribute("width") ?? /(?:^|;)\s*width:\s*([\d.]+%)/.exec(video.getAttribute("style") ?? "")?.[1] ?? null),
});

/**
 * A video on its own line, with an optional caption: `<figure data-video><video controls>
 * <figcaption>…</figcaption></figure>`. The caption is the node's inline content. `src` is empty
 * while the block waits for a video. A bare `<video>` reads as one too.
 */
export const videoBlock: NodeSpec = {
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
  },
  parseDOM: [
    {
      tag: "figure[data-video]",
      getAttrs: (dom) => {
        const video = dom.querySelector("video");
        return { ...(video ? videoAttrs(video) : { src: "" }), ...placementOf(dom) };
      },
      contentElement: (dom) => dom.querySelector("figcaption") ?? dom.ownerDocument.createElement("figcaption"),
    },
    {
      tag: "video",
      getAttrs: (dom) => (srcOf(dom) ? videoAttrs(dom) : false),
    },
  ],
  toDOM: (node): DOMOutputSpec => {
    const { src, poster, title, width, align } = node.attrs as VideoAttrs;
    const video: Record<string, string> = { controls: "", preload: "metadata", playsinline: "" };
    if (isSafeMediaSrc(src, "video")) video.src = src;
    if (poster && isSafeMediaSrc(poster, "image")) video.poster = poster;
    if (title) video.title = title;
    if (typeof width === "number") video.width = String(width);
    else if (width) video.style = `width: ${width}`;
    return ["figure", { "data-video": "", "data-align": align }, ["video", video], ["figcaption", 0]];
  },
};
