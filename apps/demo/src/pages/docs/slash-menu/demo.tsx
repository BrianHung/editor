import { Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension, definePlaceholder } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { Editor } from "@editor-components/react";
import { SlashMenu } from "@/components/ui/slash-menu";

const extension = union(
  withPriority(defineTrigger({ chars: { "/": "slash" } }), Priority.high),
  defineBasicExtension(),
  definePlaceholder({ text: "Type '/' for blocks" }),
);

export function SlashMenuDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Pick a block from the menu.</p><p></p>">
      <Editor.Content aria-label="Slash menu demo" className="min-h-24 w-full max-w-xl" />
      <SlashMenu />
    </Editor.Root>
  );
}
