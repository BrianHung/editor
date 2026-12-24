import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { bold } from "@editor-components/extensions/bold";
import { italic } from "@editor-components/extensions/italic";
import { Editor, keepFocus, useEditorView } from "@editor-components/react";

import type { Command } from "@editor-components/core";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorTooltip } from "@/components/ui/editor-tooltip";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText);

function Buttons() {
  const view = useEditorView();
  const run = (command: Command) => view && command(view.state, view.dispatch, view);
  const button = "flex size-8 items-center justify-center rounded-md hover:bg-accent";
  return (
    <div className="flex gap-1">
      <EditorTooltip label="Bold" keys={["⌘", "B"]}>
        <button type="button" aria-label="Bold" className={button} onMouseDown={keepFocus()} onClick={() => run(bold.toggle)}>
          <EditorIcons.bold className="size-4" />
        </button>
      </EditorTooltip>
      <EditorTooltip label="Italic" keys={["⌘", "I"]}>
        <button type="button" aria-label="Italic" className={button} onMouseDown={keepFocus()} onClick={() => run(italic.toggle)}>
          <EditorIcons.italic className="size-4" />
        </button>
      </EditorTooltip>
    </div>
  );
}

export function EditorTooltipDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Rest the pointer on a button above, or Tab to it, for its tooltip and keys.</p>">
      <div className="flex w-full max-w-xl flex-col gap-3">
        <Buttons />
        <Editor.Content aria-label="Editor tooltip demo" />
      </div>
    </Editor.Root>
  );
}
