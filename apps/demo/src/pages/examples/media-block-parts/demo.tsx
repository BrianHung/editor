import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { image, MediaBlock, useMediaBlock } from "@editor-components/media/react";
import { Editor, type NodeViewComponentProps } from "@editor-components/react";
import { forwardRef } from "react";
import { editorText } from "@/components/editor-text";

function Picture() {
  const block = useMediaBlock();
  if (block.status === "empty")
    return <MediaBlock.Placeholder className="rounded-md border border-dashed p-4 text-muted-foreground text-sm">Add an image</MediaBlock.Placeholder>;
  return (
    <>
      <img src={block.src} alt="" draggable={false} className="block w-full" />
      <MediaBlock.Status />
      {/* The package's stylesheet draws each side's handle. */}
      <MediaBlock.Resize side="left" />
      <MediaBlock.Resize side="right" />
    </>
  );
}

const ImageView = forwardRef<HTMLElement, NodeViewComponentProps>(({ nodeProps: _, children, ...props }, ref) => (
  <MediaBlock.Root
    {...props}
    ref={ref}
    className="my-2 data-selected:[&>[data-slot=media-frame]]:outline-2 data-selected:[&>[data-slot=media-frame]]:outline-ring [&_figcaption]:mt-1 [&_figcaption]:text-center [&_figcaption]:text-muted-foreground [&_figcaption]:text-sm [&_figcaption[data-placeholder]]:before:content-[attr(data-placeholder)]"
  >
    <MediaBlock.Frame className="relative">
      <Picture />
    </MediaBlock.Frame>
    <MediaBlock.Caption placeholder="Add a caption">{children}</MediaBlock.Caption>
  </MediaBlock.Root>
));

const extension = union(basicSetup(), editorText, image({ component: ImageView }));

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
