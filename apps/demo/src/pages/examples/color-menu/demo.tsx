import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { color } from "@editor-components/extensions/color";
import { Editor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import { ColorMenu, lastColorKey } from "@/components/ui/color-menu";

const extension = union(basicSetup(), color(), lastColorKey());

export function ColorMenuDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Select some of this text, then open the color button to give it a text color or a background. ⌘⇧H applies the one you picked last.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-4">
        <Toolbar.Root
          aria-label="Formatting"
          className="w-fit rounded-editor-menu border border-editor-menu-border bg-editor-menu-background px-(--editor-menu-padding-inline) py-(--editor-menu-padding-block) shadow-editor-menu"
        >
          <ColorMenu />
        </Toolbar.Root>
        <Editor.Content aria-label="Color menu demo" />
      </div>
    </Editor.Root>
  );
}
