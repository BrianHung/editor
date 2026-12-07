import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineImage } from "@editor-components/media";
import { defineImageViews } from "@editor-components/media/react";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";
import { ImageControls } from "@/components/ui/image-controls";

// Files become data: URLs here; pass `upload` to send them to your storage instead.
const extension = union(defineBasicExtension(), defineImage(), defineImageViews());

const content = `
  <p>Click the image for its toolbar, or drag its sides to resize it. Drop or paste an image to add one.</p>
  <figure data-align="center" data-aspect-ratio="1.7778"><img src="/images/hills.svg" alt="Green hills under an orange sun" width="420"><figcaption>Hills at dusk</figcaption></figure>
  <p>Images sit in a line too <img src="/images/leaf.svg" alt="leaf">, as tall as the text.</p>
  <figure><img src=""><figcaption></figcaption></figure>
`;

export function ImageDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Image demo" className="w-full max-w-xl pl-12" />
      <BlockHandle />
      <ImageControls />
    </Editor.Root>
  );
}
