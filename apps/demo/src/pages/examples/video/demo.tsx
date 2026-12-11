import { union } from "@editor-components/core";
import { defineEmbed } from "@editor-components/embed";
import { defineEmbedViews } from "@editor-components/embed/react";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor } from "@editor-components/react";
import { defineVideo } from "@editor-components/media";
import { defineVideoViews } from "@editor-components/media/react";
import { EmbedControls } from "@/components/ui/embed-controls";
import { loom } from "@/components/ui/embed-provider-loom";
import { vimeo } from "@/components/ui/embed-provider-vimeo";
import { youtube } from "@/components/ui/embed-provider-youtube";
import { SlashMenu } from "@/components/ui/slash-menu";
import { VideoControls } from "@/components/ui/video-controls";

// Files become data: URLs here; pass `upload` to send them to your storage instead. With
// defineEmbed and these providers, a YouTube, Vimeo or Loom link given to a video's picker becomes an embed.
const extension = union(defineBasicExtension(), defineVideo(), defineVideoViews(), defineEmbed({ providers: [youtube, vimeo, loom] }), defineEmbedViews());

const content = `
  <p>Click the video to select it, then play it. Drag its sides to resize it, or type <code>/video</code> for another.</p>
  <figure data-node="video"><video src="https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4" width="420"></video><figcaption>A flower opening, from MDN's examples</figcaption></figure>
  <figure data-node="video"><video></video></figure>
  <p></p>
`;

export function VideoDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Video demo" className="w-full max-w-xl" />
      <SlashMenu />
      <VideoControls />
      <EmbedControls />
    </Editor.Root>
  );
}
