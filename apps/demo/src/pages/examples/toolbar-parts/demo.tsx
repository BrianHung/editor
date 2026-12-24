import { basicSetup } from "@editor-components/basic";
import { setBlockType, union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";
import { editorText } from "@/components/editor-text";

const basic = union(basicSetup(), editorText);

const button = "h-7 min-w-7 rounded px-1.5 text-sm hover:bg-muted data-active:bg-foreground data-active:text-background data-disabled:opacity-40";

export function ToolbarPartsDemo() {
  return (
    <Editor.Root
      extension={basic}
      defaultContent="<p>Select some text, then make it <strong>bold</strong> or a heading. A button shows <code>data-active</code> where the selection is.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-2">
        <Toolbar.Root aria-label="Formatting" className="flex items-center gap-1 rounded-lg border p-1">
          <Toolbar.Group aria-label="Marks" className="flex gap-1">
            <Toolbar.Mark mark="strong" aria-label="Bold" className={`${button} font-bold`}>
              B
            </Toolbar.Mark>
            <Toolbar.Mark mark="em" aria-label="Italic" className={`${button} italic`}>
              I
            </Toolbar.Mark>
          </Toolbar.Group>
          <Toolbar.Separator className="mx-1 h-5 w-px bg-border" />
          <Toolbar.Block node="heading" attrs={{ level: 1 }} aria-label="Heading 1" className={button}>
            H1
          </Toolbar.Block>
          <Toolbar.Button command={setBlockType("paragraph")} aria-label="Text" className={button}>
            ¶
          </Toolbar.Button>
        </Toolbar.Root>
        <Editor.Content aria-label="Toolbar parts demo" className="rounded-lg border p-4" />
      </div>
    </Editor.Root>
  );
}
