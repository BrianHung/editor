import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor } from "@editor-components/react";
import { LinkPopover } from "@/components/ui/link-popover";

const extension = defineBasicExtension();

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
