import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { useState } from "react";
import { BlockHandle } from "@/components/ui/block-handle";
import { useBlockMenu } from "@/components/ui/block-menu-state";
import type { MoveDestination } from "@/components/ui/block-menu-sections";
import { EditorIcons } from "@/lib/editor-icons";
import { EditorMenuItem } from "@/components/ui/editor-menu";

const extension = basicSetup();

function PinItem({ onPin }: { onPin: (text: string) => void }) {
  const { block } = useBlockMenu();
  const view = useEditorView();
  if (!block || !view) return null;
  return (
    <EditorMenuItem
      icon={<EditorIcons.moveUp className="size-(--editor-icon-size)" />}
      onClick={() => onPin(view.state.doc.textBetween(block.from, block.to, " "))}
    >
      Pin to the top
    </EditorMenuItem>
  );
}

const PLACES: MoveDestination[] = [
  { id: "roadmap", label: "Roadmap", icon: <EditorIcons.page className="size-(--editor-icon-size)" /> },
  { id: "archive", label: "Archive", icon: <EditorIcons.page className="size-(--editor-icon-size)" /> },
];

export function BlockHandleAppActions() {
  const [pinned, setPinned] = useState<string[]>([]);
  const [moved, setMoved] = useState<string[]>([]);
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
      {moved.length > 0 && (
        <ul className="text-sm" aria-label="Moved">
          {moved.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      <Editor.Root extension={extension} defaultContent="<p>Ship the beta on Friday.</p><p>Write the release notes.</p><p>Thank the testers.</p>">
        <Editor.Content aria-label="Block handle with the app's actions" className="w-full pl-12" />
        <BlockHandle
          lastEdited={() => ({ name: "Ada", when: "Today at 5:03 PM" })}
          moveTo={{
            destinations: PLACES,
            onMove: (place, content) => setMoved((list) => [...list, `${content.content.textBetween(0, content.content.size, " ")} → ${place.label}`]),
          }}
        >
          <PinItem onPin={(text) => setPinned((list) => (list.includes(text) ? list : [...list, text]))} />
        </BlockHandle>
      </Editor.Root>
    </div>
  );
}
