import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineImage } from "@editor-components/media";
import { defineImageViews, useImageToolbar } from "@editor-components/media/react";
import { Editor } from "@editor-components/react";
import { MediaAlignMenu, MediaCaptionButton, MediaDeleteButton, MediaToolbar } from "@/components/ui/media-controls";

const extension = union(defineBasicExtension(), defineImage(), defineImageViews());

/** A toolbar of three of the parts, for an image block: align, caption and delete. */
function ImageToolbar() {
  const toolbar = useImageToolbar();
  return (
    <MediaToolbar toolbar={toolbar} label="Image">
      <MediaAlignMenu toolbar={toolbar} />
      <MediaCaptionButton toolbar={toolbar} />
      <MediaDeleteButton toolbar={toolbar} />
    </MediaToolbar>
  );
}

const content = `
  <p>Point at the image for its toolbar in the corner: align it, give it a caption, or delete it.</p>
  <figure data-align="center"><img src="/images/hills.svg" alt="Green hills under an orange sun" width="360"><figcaption>Hills at dusk</figcaption></figure>
`;

export function MediaControlsDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Media controls demo" className="w-full max-w-xl" />
      <ImageToolbar />
    </Editor.Root>
  );
}
