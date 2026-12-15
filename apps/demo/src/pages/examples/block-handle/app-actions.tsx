import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { useState } from "react";
import { BlockHandle } from "@/components/ui/block-handle";
import { useBlockMenu } from "@/components/ui/block-menu";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenuItem } from "@/components/ui/editor-menu";

const extension = defineBasicExtension();

function PinItem({ onPin }: { onPin: (text: string) => void }) {
  const { block } = useBlockMenu();
  const view = useEditorView();
  if (!block || !view) return null;
  return (
    <EditorMenuItem icon={<EditorIcons.moveUp className="size-4" />} onClick={() => onPin(view.state.doc.textBetween(block.from, block.to, " "))}>
      Pin to the top
    </EditorMenuItem>
  );
}

export function BlockHandleAppActions() {
  const [pinned, setPinned] = useState<string[]>([]);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <div className="text-sm">
        <span className="font-medium">Pinned</span>
        {pinned.length ? (
          <ul className="list-disc pl-5">
            {pinned.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nothing yet. Open a block's menu and pick Pin to the top.</p>
        )}
      </div>
      <Editor.Root extension={extension} defaultContent="<p>Ship the beta on Friday.</p><p>Write the release notes.</p><p>Thank the testers.</p>">
        <Editor.Content aria-label="Block handle with the app's actions" className="w-full pl-12" />
        <BlockHandle lastEdited={() => ({ name: "Ada", when: "Today at 5:03 PM" })}>
          <PinItem onPin={(text) => setPinned((list) => (list.includes(text) ? list : [...list, text]))} />
        </BlockHandle>
      </Editor.Root>
    </div>
  );
}
