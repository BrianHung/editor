import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineImage } from "@editor-components/image";
import { defineImageViews } from "@editor-components/image/react";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";
import { ImageControls } from "@/components/ui/image-controls";

// Files become data: URLs here; pass `upload` to send them to your storage instead.
const extension = union(defineBasicExtension(), defineImage(), defineImageViews());

const content = `
  <p>Click the image for its toolbar, or drag its sides to resize it. Drop or paste an image to add one.</p>
  <figure data-align="center"><img src="/images/hills.svg" alt="Green hills under an orange sun" width="420"><figcaption>Hills at dusk</figcaption></figure>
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
