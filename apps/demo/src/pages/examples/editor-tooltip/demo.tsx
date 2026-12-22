import { basicSetup } from "@editor-components/basic";
import { toggleBold } from "@editor-components/extensions/bold";
import { toggleItalic } from "@editor-components/extensions/italic";
import { Editor, keepFocus, useEditorView } from "@editor-components/react";

import type { Command } from "@editor-components/core";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorTooltip } from "@/components/ui/editor-tooltip";

const extension = basicSetup();

function Buttons() {
  const view = useEditorView();
  const run = (command: Command) => view && command(view.state, view.dispatch, view);
  const button = "flex size-8 items-center justify-center rounded-editor-menu-item hover:bg-editor-menu-hover";
  return (
    <div className="flex gap-1">
      <EditorTooltip label="Bold" keys={["⌘", "B"]}>
        <button type="button" aria-label="Bold" className={button} onMouseDown={keepFocus()} onClick={() => run(toggleBold)}>
          <EditorIcons.bold className="size-(--editor-icon-size)" />
        </button>
      </EditorTooltip>
      <EditorTooltip label="Italic" keys={["⌘", "I"]}>
        <button type="button" aria-label="Italic" className={button} onMouseDown={keepFocus()} onClick={() => run(toggleItalic)}>
          <EditorIcons.italic className="size-(--editor-icon-size)" />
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
