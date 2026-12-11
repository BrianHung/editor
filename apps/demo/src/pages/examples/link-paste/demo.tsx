import { union } from "@editor-components/core";
import { defineEmbed } from "@editor-components/embed";
import { defineEmbedViews } from "@editor-components/embed/react";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineMentions, type LinkMetadata, type ResolveLink } from "@editor-components/mentions";
import { defineMentionViews } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { EmbedControls } from "@/components/ui/embed-controls";
import { providers } from "@/components/ui/embed-providers";
import { PasteMenu } from "@/components/ui/paste-menu";

// A stand-in for your server reading a page's <title> and icon: the editor never fetches anything
// itself. It answers after a second, and fails for any page it doesn't know.
const pages: Record<string, LinkMetadata> = {
  "https://prosemirror.net/": { title: "ProseMirror", icon: "https://prosemirror.net/favicon.ico" },
  "https://www.youtube.com/watch?v=aqz-KE-bpKQ": { title: "Big Buck Bunny 60fps 4K", icon: "https://www.youtube.com/favicon.ico" },
};
const resolveLink: ResolveLink = (url, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => (pages[url] ? resolve(pages[url]) : reject(new Error(`No page at ${url}`))), 1000);
    signal.addEventListener("abort", () => clearTimeout(timer));
  });

const extension = union(defineBasicExtension(), defineMentions({ resolveLink }), defineMentionViews(), defineEmbed({ providers }), defineEmbedViews());

const content = `
  <p>Copy <code>https://prosemirror.net/</code> and paste it here, or on the empty line below: the menu offers a mention, the link, a bookmark or an embed.</p>
  <p></p>
`;

export function LinkPasteDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Link paste demo" className="w-full max-w-xl" />
      <PasteMenu />
      <EmbedControls />
    </Editor.Root>
  );
}
