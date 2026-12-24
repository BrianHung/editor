import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { color } from "@editor-components/extensions/color";
import { Editor } from "@editor-components/react";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, color());

export function BubbleToolbarAbove() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Select a few words of this sentence: the toolbar appears centred above them, and goes when the selection does.</p>"
    >
      <Editor.Content aria-label="Bubble toolbar above the selection" className="w-full max-w-xl" />
      <BubbleToolbar placement="above" />
    </Editor.Root>
  );
}
