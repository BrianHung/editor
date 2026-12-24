import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { LinkPopover } from "@/components/ui/link-popover";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText);

export function LinkPopoverDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent='<p>Put the cursor in <a href="https://prosemirror.net">this link</a> to open, copy, edit or remove it. Select text and press ⌘K to add one.</p>'
    >
      <Editor.Content aria-label="Link popover demo" className="w-full max-w-xl" />
      <LinkPopover />
    </Editor.Root>
  );
}
