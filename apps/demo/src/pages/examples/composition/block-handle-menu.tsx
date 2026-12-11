import { Menu } from "@base-ui/react/menu";
import { defineBlockSelection } from "@editor-components/block-selection";
import { setBlockType, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { deleteBlock, duplicateBlock } from "@editor-components/extensions/block-actions";
import { Editor, useEditorView } from "@editor-components/react";
import type { Command } from "prosemirror-state";
import { BlockHandle } from "@/components/ui/block-handle";
import { onBlock, useBlockMenu } from "@/components/ui/block-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenuItem, EditorMenuSeparator } from "@/components/ui/editor-menu";

const extension = union(defineBasicExtension(), defineBlockSelection());

/** The app's own block menu: three actions on the handle's block, and no search. */
function ShortMenu() {
  const { block } = useBlockMenu();
  const view = useEditorView();
  if (!block) return null;
  const run = (command: Command) => view && command(view.state, view.dispatch, view);
  return (
    <Menu.List aria-label="Block" className="flex flex-col gap-(--editor-menu-item-spacing) outline-none">
      <EditorMenuItem icon={<EditorIcons.text className="size-4" />} onClick={() => run(onBlock(block, setBlockType("paragraph"), { text: true }))}>
        Make plain text
      </EditorMenuItem>
      <EditorMenuItem icon={<EditorIcons.copy className="size-4" />} onClick={() => run(onBlock(block, duplicateBlock()))}>
        Duplicate
      </EditorMenuItem>
      <EditorMenuSeparator />
      <EditorMenuItem icon={<EditorIcons.trash className="size-4" />} onClick={() => run(onBlock(block, deleteBlock()))}>
        Delete
      </EditorMenuItem>
    </Menu.List>
  );
}

export function BlockHandleWithOwnMenu() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<h2>A handle with the app's menu</h2><p>Point at a block: ⋮⋮ drags it, or opens a menu of the app's own.</p><p>There is no + here: the app left it out.</p>"
    >
      <Editor.Content aria-label="Block handle with its own menu" className="w-full max-w-xl pl-12" />
      <BlockHandle.Root>
        <BlockHandle.Positioner>
          <BlockHandle.Menu>
            <BlockHandle.Drag />
            <BlockHandle.MenuContent className="w-48">
              <ShortMenu />
            </BlockHandle.MenuContent>
          </BlockHandle.Menu>
        </BlockHandle.Positioner>
      </BlockHandle.Root>
    </Editor.Root>
  );
}
