import { Popover } from "@base-ui/react/popover";
import { basicSetup } from "@editor-components/basic";
import { blockHandle } from "@editor-components/block-handle";
import { BlockHandle, useBlockHandle } from "@editor-components/block-handle/react";
import { union } from "@editor-components/core";
import { Editor, usePortalContainer } from "@editor-components/react";
import { editorText } from "@/components/editor-text";
import { useFinalFocus } from "@/components/ui/editor-popover";

const extension = union(basicSetup(), editorText, blockHandle());

const button = "flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted";

function Handle() {
  const finalFocus = useFinalFocus();
  const handle = useBlockHandle();
  const container = usePortalContainer();
  return (
    <BlockHandle.Root value={handle}>
      <Popover.Root open={handle.open}>
        <Popover.Portal container={container}>
          <Popover.Positioner anchor={handle.anchor} side="left" align="center" className="z-30">
            <Popover.Popup {...handle.popupProps} initialFocus={false} finalFocus={finalFocus} role="presentation" className="flex pr-1 outline-none">
              <BlockHandle.Add insertText="" aria-label="Add a block below" className={button}>
                +
              </BlockHandle.Add>
              <BlockHandle.Drag aria-label="Drag to move" className={`${button} cursor-grab data-dragging:cursor-grabbing`}>
                ⋮⋮
              </BlockHandle.Drag>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </BlockHandle.Root>
  );
}

export function BlockHandlePartsDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Hover a block for its handle.</p><p>+ adds a block below it.</p><p>Drag ⋮⋮ to move it.</p>">
      <Editor.Content aria-label="Block handle parts demo" className="w-full max-w-xl rounded-lg border py-4 pr-4 pl-16" />
      <Handle />
    </Editor.Root>
  );
}
