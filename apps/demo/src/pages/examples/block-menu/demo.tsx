import { defineBlockSelection } from "@editor-components/block-selection";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineBlockIds } from "@editor-components/block-ids";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";

const extension = union(defineBasicExtension(), defineBlockSelection(), defineBlockIds());

export function BlockMenuDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Point at a block and click its ⋮⋮ handle for the block menu.</p><p>Search it, turn this block into a heading, color it, duplicate it or move it.</p>"
    >
      <Editor.Content aria-label="Block menu demo" className="w-full max-w-xl pl-12" />
      <BlockHandle />
    </Editor.Root>
  );
}
