import { union } from "@editor-components/core";
import type { BookmarkFetcher } from "@editor-components/embed";
import { embed } from "@editor-components/embed/react";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmbedControls } from "@/components/ui/embed-controls";
import { codepen } from "@/lib/embed-provider-codepen";
import { figma } from "@/lib/embed-provider-figma";
import { googleMaps } from "@/lib/embed-provider-google-maps";
import { loom } from "@/lib/embed-provider-loom";
import { spotify } from "@/lib/embed-provider-spotify";
import { vimeo } from "@/lib/embed-provider-vimeo";
import { x } from "@/lib/embed-provider-x";
import { youtube } from "@/lib/embed-provider-youtube";
import { SlashMenu } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";

// A stand-in for your server reading a page's <meta> tags: the editor never fetches anything itself.
const pages: Record<string, Awaited<ReturnType<BookmarkFetcher>>> = {
  "https://prosemirror.net/": {
    title: "ProseMirror",
    description: "A toolkit for building rich-text editors on the web.",
    icon: "https://prosemirror.net/favicon.ico",
  },
};
const fetchBookmark: BookmarkFetcher = async (url) => pages[url] ?? null;

// The sites whose links embed: the package names none. Each is a registry recipe (embed-provider-*),
// copied in to edit, or write your own `EmbedProvider`.
const providers = [youtube, vimeo, loom, figma, codepen, googleMaps, spotify, x];

const extension = union(basicSetup(), editorText, embed({ providers, fetchBookmark }));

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
