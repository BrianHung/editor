import { union } from "@editor-components/core";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor } from "@editor-components/react";
import { SlashMenu } from "@/components/ui/slash-menu";

const extension = union(defineBasicExtension(), definePlaceholder({ text: "Type '/' for blocks" }));

export function SlashMenuDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Pick a block from the menu.</p><p></p>">
      <Editor.Content aria-label="Slash menu demo" className="min-h-24 w-full max-w-xl" />
      <SlashMenu />
    </Editor.Root>
  );
}
