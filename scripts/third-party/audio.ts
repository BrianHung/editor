// A media block of a package's own: its node, its spec in `mediaBlockFacet`, and its attributes merged
// into `MediaBlockAttrs`, so `mediaBlock.insert("audio", …)` is typed by them.
import { nodeSpecs, union } from "@editor-components/core";
import { mediaBlock } from "@editor-components/media";

export interface AudioAttrs {
  src: string;
  loop: boolean;
}

declare module "@editor-components/media" {
  interface MediaBlockAttrs {
    audio: AudioAttrs;
  }
}

export const audio = () =>
  union(
    nodeSpecs.of({
      audio: {
        group: "block",
        content: "inline*",
        isolating: true,
        selectable: true,
        attrs: { src: { default: "" }, loop: { default: false } },
        toDOM: (node) => ["figure", { "data-node": "audio" }, ["audio", { src: node.attrs.src, controls: "" }], ["figcaption", 0]],
      },
    }),
    mediaBlock({ name: "audio", accept: (file) => file.type.startsWith("audio/") }),
  );
