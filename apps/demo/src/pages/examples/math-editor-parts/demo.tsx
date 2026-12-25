import { Popover } from "@base-ui/react/popover";
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { math, MathEditor, useMathEditor } from "@editor-components/math/react";
import { Editor, usePortalContainer } from "@editor-components/react";
import "@editor-components/math/katex.css";
import { editorText } from "@/components/editor-text";
import { useFinalFocus } from "@/components/ui/editor-popover";

const extension = union(basicSetup(), editorText, math());

function EquationField() {
  const finalFocus = useFinalFocus();
  const { open, anchor, close } = useMathEditor();
  const container = usePortalContainer();
  return (
    <Popover.Root open={open} onOpenChange={(next, { reason }) => !next && close({ focus: reason === "escape-key" })}>
      <Popover.Portal container={container}>
        <Popover.Positioner anchor={anchor} side="bottom" align="start" sideOffset={6} className="z-50">
          <Popover.Popup
            aria-label="Equation"
            initialFocus={false}
            finalFocus={finalFocus}
            className="flex w-72 flex-col gap-1 rounded-lg border bg-background p-2 shadow-md outline-none"
          >
            <div className="flex items-start gap-2">
              <MathEditor.Input className="field-sizing-content min-w-0 flex-1 resize-none bg-transparent font-mono text-sm outline-none" />
              <MathEditor.Done className="rounded bg-foreground px-2 py-0.5 text-background text-xs">Done</MathEditor.Done>
            </div>
            <MathEditor.ErrorMessage className="text-red-600 text-xs" />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function MathEditorPartsDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent={'<p>Click the equation to edit its TeX: <span data-node="math-inline">e^{i\\pi} + 1 = 0</span>. A typo shows the error message.</p>'}
    >
      <Editor.Content aria-label="Math editor parts demo" className="w-full max-w-xl rounded-lg border p-4" />
      <EquationField />
    </Editor.Root>
  );
}
