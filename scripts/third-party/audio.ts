// A media block of a package's own: its node, its spec in `mediaBlocks`, and its attributes merged
// into `MediaBlockAttrs`, so `insertMedia("audio", …)` is typed by them.
import { defineNodes, union } from "@editor-components/core";
import { defineMediaBlock } from "@editor-components/media";

export interface AudioAttrs {
  src: string;
  loop: boolean;
}

declare module "@editor-components/media" {
  interface MediaBlockAttrs {
    audio: AudioAttrs;
  }
}

export const defineAudio = () =>
  union(
    defineNodes({
      audio: {
        group: "block",
        content: "inline*",
        isolating: true,
        selectable: true,
        attrs: { src: { default: "" }, loop: { default: false } },
        toDOM: (node) => ["figure", { "data-node": "audio" }, ["audio", { src: node.attrs.src, controls: "" }], ["figcaption", 0]],
      },
    }),
    defineMediaBlock({ name: "audio", accept: (file) => file.type.startsWith("audio/") }),
  );
