import { Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";
import { SlashMenu } from "@/components/ui/slash-menu";

const extension = union(withPriority(defineTrigger({ chars: { "/": "slash" } }), Priority.high), defineBasicExtension());

export function BlockHandleDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Point at a block to see its handle.</p><p>Drag ⋮⋮ to move a block, or click it for the block's menu.</p><p>Click + to add a block below.</p>"
    >
      <Editor.Content aria-label="Block handle demo" className="w-full max-w-xl pl-12" />
      <BlockHandle />
      <SlashMenu />
    </Editor.Root>
  );
}
