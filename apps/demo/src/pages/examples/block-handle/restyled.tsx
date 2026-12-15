import { defineBasicExtension } from "@editor-components/basic";
import { defineBlockSelection } from "@editor-components/block-selection";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import type { CSSProperties } from "react";
import { BlockHandle } from "@/components/ui/block-handle";

const extension = union(defineBasicExtension(), defineBlockSelection());

const tokens = {
  "--editor-handle-foreground": "#7c3aed",
  "--editor-handle-radius": "9999px",
  "--editor-handle-offset": "10px",
  "--editor-drop-indicator-color": "#7c3aed",
  "--editor-drop-indicator-width": "3px",
  "--editor-block-selection": "rgb(124 58 237 / 0.12)",
} as CSSProperties;

export function BlockHandleRestyled() {
  return (
    <div style={tokens} className="w-full max-w-xl">
      <Editor.Root
        extension={extension}
        defaultContent="<p>The handle, its drop line and selected blocks take this box's tokens.</p><p>Drag ⋮⋮ to see the line, or press Escape to select a block.</p>"
      >
        <Editor.Content aria-label="Restyled block handle" className="w-full pl-12" />
        <BlockHandle slash={false} />
      </Editor.Root>
    </div>
  );
}
