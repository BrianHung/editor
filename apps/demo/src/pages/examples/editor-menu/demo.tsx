import { basicSetup } from "@editor-components/basic";
import { toggleBold } from "@editor-components/extensions/bold";
import { toggleItalic } from "@editor-components/extensions/italic";
import { Editor, useEditorView } from "@editor-components/react";

import type { Command } from "@editor-components/core";
import { EditorIcons } from "@/lib/editor-icons";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuLabel,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/components/ui/editor-menu";

const extension = basicSetup();

function MoreMenu() {
  const view = useEditorView();
  const run = (command: Command) => {
    if (!view) return;
    command(view.state, view.dispatch, view);
    view.focus();
  };
  const insert = (text: string) => run((state, dispatch) => (dispatch?.(state.tr.insertText(text)), true));
  return (
    <EditorMenu>
      <EditorMenuTrigger aria-label="More" className="flex size-8 items-center justify-center rounded-editor-menu-item hover:bg-editor-menu-hover">
        <EditorIcons.more className="size-(--editor-icon-size)" />
      </EditorMenuTrigger>
      <EditorMenuContent>
        <EditorMenuGroup>
          <EditorMenuLabel>Format</EditorMenuLabel>
          <EditorMenuItem icon={<EditorIcons.bold className="size-(--editor-icon-size)" />} shortcut="⌘B" onClick={() => run(toggleBold)}>
            Bold
          </EditorMenuItem>
          <EditorMenuItem icon={<EditorIcons.italic className="size-(--editor-icon-size)" />} shortcut="⌘I" onClick={() => run(toggleItalic)}>
            Italic
          </EditorMenuItem>
        </EditorMenuGroup>
        <EditorMenuSeparator />
        <EditorSubmenu>
          <EditorSubmenuTrigger icon={<EditorIcons.plus className="size-(--editor-icon-size)" />}>Insert</EditorSubmenuTrigger>
          <EditorMenuContent side="right" align="start">
            <EditorMenuItem description="As you'd write it" onClick={() => insert(new Date().toLocaleDateString(undefined, { dateStyle: "long" }))}>
              Today's date
            </EditorMenuItem>
            <EditorMenuItem onClick={() => insert("→")}>An arrow</EditorMenuItem>
          </EditorMenuContent>
        </EditorSubmenu>
      </EditorMenuContent>
    </EditorMenu>
  );
}

export function EditorMenuDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Select a word, then open ⋯ above to format it, or put the cursor somewhere and insert from the submenu.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-3">
        <MoreMenu />
        <Editor.Content aria-label="Editor menu demo" />
      </div>
    </Editor.Root>
  );
}
