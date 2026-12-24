import { basicSetup } from "@editor-components/basic";
import { blockSelection } from "@editor-components/block-selection";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import type { CSSProperties } from "react";
import { BlockHandle } from "@/components/ui/block-handle";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, blockSelection());

// shadcn's variables on an element restyle what is inside it: the drop line and selected blocks are
// in --primary, the handle's dots in --muted-foreground. Its corners are a class's.
const theme = { "--primary": "#7c3aed", "--muted-foreground": "#7c3aed" } as CSSProperties;

export function BlockHandleRestyled() {
  return (
    <div style={theme} className="w-full max-w-xl [&_[data-slot=block-handle]_button]:rounded-full">
      <Editor.Root
        extension={extension}
        defaultContent="<p>The handle, its drop line and selected blocks take this box's colors.</p><p>Drag ⋮⋮ to see the line, or press Escape to select a block.</p>"
      >
        <Editor.Content aria-label="Restyled block handle" className="w-full pl-12" />
        <BlockHandle slash={false} />
      </Editor.Root>
    </div>
  );
}
