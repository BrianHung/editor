import { union } from "@editor-components/core";
import { embed } from "@editor-components/embed/react";
import { basicSetup } from "@editor-components/basic";
import type { LinkMetadata, LinkResolver } from "@editor-components/mentions";
import { mentions } from "@editor-components/mentions/react";
import { Editor } from "@editor-components/react";
import { EmbedControls } from "@/components/ui/embed-controls";
import { providers } from "@/lib/embed-providers";
import { PasteMenu } from "@/components/ui/paste-menu";
import { editorText } from "@/components/editor-text";

// A stand-in for your server reading a page's <title> and icon: the editor never fetches anything
// itself. It answers after a second, and fails for any page it doesn't know.
const pages: Record<string, LinkMetadata> = {
  "https://prosemirror.net/": { title: "ProseMirror", icon: "https://prosemirror.net/favicon.ico" },
  "https://www.youtube.com/watch?v=aqz-KE-bpKQ": { title: "Big Buck Bunny 60fps 4K", icon: "https://www.youtube.com/favicon.ico" },
};
const resolveLink: LinkResolver = (url, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => (pages[url] ? resolve(pages[url]) : reject(new Error(`No page at ${url}`))), 1000);
    signal.addEventListener("abort", () => clearTimeout(timer));
  });

const extension = union(basicSetup(), editorText, mentions({ resolveLink }), embed({ providers }));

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
