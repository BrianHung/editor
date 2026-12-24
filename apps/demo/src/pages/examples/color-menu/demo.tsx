import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { color } from "@editor-components/extensions/color";
import { Editor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import { ColorMenu, lastColorKey } from "@/components/ui/color-menu";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, color(), lastColorKey());

export function ColorMenuDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Select some of this text, then open the color button to give it a text color or a background. ⌘⇧H applies the one you picked last.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-4">
        <Toolbar.Root aria-label="Formatting" className="w-fit rounded-lg border border-border bg-popover px-1 py-1 shadow-md">
          <ColorMenu />
        </Toolbar.Root>
        <Editor.Content aria-label="Color menu demo" />
      </div>
    </Editor.Root>
  );
}
