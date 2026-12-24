import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { editorText } from "@/components/editor-text";

const basic = union(basicSetup(), editorText);

export function EditorPartsDemo() {
  return (
    <Editor.Root
      extension={basic}
      defaultContent="<h2>Unstyled</h2><p>The root and its text, with a border and padding of the app's. Type, or try <code>#</code> and a space for a heading.</p>"
    >
      <Editor.Content aria-label="Editor parts demo" className="w-full max-w-xl rounded-lg border p-4 outline-none focus-within:border-foreground/40" />
    </Editor.Root>
  );
}
