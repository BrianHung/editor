import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { defineImage } from "@editor-components/media";
import { defineImageViews, MediaBlock, useMediaBlock } from "@editor-components/media/react";
import { Editor, type NodeViewComponentProps } from "@editor-components/react";
import { forwardRef } from "react";

function Picture() {
  const block = useMediaBlock();
  if (block.status === "empty")
    return <MediaBlock.Placeholder className="rounded border border-dashed p-4 text-muted-foreground text-sm">Add an image</MediaBlock.Placeholder>;
  return (
    <>
      <img src={block.src} alt="" draggable={false} className="block w-full" />
      <MediaBlock.Status />
      <MediaBlock.Resize side="left" className="absolute inset-y-0 left-1 my-auto h-10 w-1.5 cursor-ew-resize rounded bg-foreground/60" />
      <MediaBlock.Resize side="right" className="absolute inset-y-0 right-1 my-auto h-10 w-1.5 cursor-ew-resize rounded bg-foreground/60" />
    </>
  );
}

const ImageView = forwardRef<HTMLElement, NodeViewComponentProps>(({ nodeProps: _, children, ...props }, ref) => (
  <MediaBlock.Root
    {...props}
    ref={ref}
    className="my-2 data-selected:outline-2 data-selected:outline-blue-500 [&_figcaption]:mt-1 [&_figcaption]:text-center [&_figcaption]:text-muted-foreground [&_figcaption]:text-sm [&_figcaption[data-placeholder]]:before:content-[attr(data-placeholder)]"
  >
    <MediaBlock.Frame className="relative">
      <Picture />
    </MediaBlock.Frame>
    <MediaBlock.Caption placeholder="Add a caption">{children}</MediaBlock.Caption>
  </MediaBlock.Root>
));

const extension = union(defineBasicExtension(), defineImage(), defineImageViews({ component: ImageView }));

const content = `
  <p>Click the image to select it, then drag a side to resize it.</p>
  <figure><img src="/images/hills.svg" alt="Green hills under an orange sun" width="360"><figcaption>Hills at dusk</figcaption></figure>
`;

export function MediaBlockPartsDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Media block parts demo" className="w-full max-w-xl rounded-lg border p-4" />
    </Editor.Root>
  );
}
