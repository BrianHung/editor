import { union } from "@editor-components/core";
import { defineEmbed, type FetchBookmark } from "@editor-components/embed";
import { defineEmbedViews } from "@editor-components/embed/react";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmbedControls } from "@/components/ui/embed-controls";
import { SlashMenu } from "@/components/ui/slash-menu";

// A stand-in for your server reading a page's <meta> tags: the editor never fetches anything itself.
const pages: Record<string, Awaited<ReturnType<FetchBookmark>>> = {
  "https://prosemirror.net/": {
    title: "ProseMirror",
    description: "A toolkit for building rich-text editors on the web.",
    icon: "https://prosemirror.net/favicon.ico",
  },
};
const fetchBookmark: FetchBookmark = async (url) => pages[url] ?? null;

const extension = union(defineBasicExtension(), defineEmbed({ fetchBookmark }), defineEmbedViews());

const content = `
  <figure data-node="embed" data-url="https://www.youtube.com/watch?v=aqz-KE-bpKQ"><figcaption>Big Buck Bunny, from the Blender Foundation.</figcaption></figure>
  <p>Paste a YouTube, Figma or Google Maps link on an empty line, or type <code>/embed</code>.</p>
  <figure data-node="bookmark"><a href="https://prosemirror.net/"></a></figure>
  <p></p>
`;

export function EmbedDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Embed demo" className="w-full max-w-xl pl-12" />
      <BlockHandle />
      <SlashMenu />
      <EmbedControls />
    </Editor.Root>
  );
}
