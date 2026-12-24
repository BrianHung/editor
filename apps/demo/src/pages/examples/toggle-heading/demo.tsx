import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { SlashMenu } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText);

export function ToggleHeadingDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent={`<div data-node="toggle_heading"><h2>Launch checklist</h2><p>Click the arrow, or press ⌘Return in the heading, to fold what's under it.</p><p>Return at the end of the heading starts a block inside.</p></div><div data-node="toggle_heading"><h3>Open questions</h3></div><p>Type <code>## </code> then <code>&gt; </code>, or <code>/toggle</code>, for another.</p>`}
    >
      <Editor.Content aria-label="Toggle heading demo" className="w-full max-w-xl pl-8" />
      <SlashMenu />
    </Editor.Root>
  );
}
