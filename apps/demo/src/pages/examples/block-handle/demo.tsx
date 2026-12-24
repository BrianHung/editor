import { blockSelection } from "@editor-components/block-selection";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";
import { SlashMenu } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, blockSelection());

export function BlockHandleDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Point at a block to see its handle.</p><p>Drag ⋮⋮ to move a block, or click it for the block's menu.</p><p>Click + to add a block below.</p><p>Press Escape to select a block, then Shift+↓ for more, or drag across the margin.</p>"
    >
      <Editor.Content aria-label="Block handle demo" className="w-full max-w-xl pl-12" />
      <BlockHandle />
      <SlashMenu />
    </Editor.Root>
  );
}
