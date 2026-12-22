import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import type { CSSProperties } from "react";
import { FormattingToolbar } from "@/components/ui/formatting-toolbar";

const extension = basicSetup();

// Variables on an element restyle the toolbar inside it and nothing else on the page: its buttons'
// size is the editor's token, the fill under the pointer shadcn's --accent; the corners are a class's.
const roundToolbar = {
  "--editor-toolbar-button-size": "2.25rem",
  "--accent": "light-dark(#e0e7ff, #312e81)",
  "--accent-foreground": "light-dark(#4338ca, #a5b4fc)",
} as CSSProperties;

export function RestyledToolbar() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>The same toolbar with round buttons and an accent: select text and try it.</p>">
      <div style={roundToolbar} className="flex w-full max-w-xl flex-col gap-4">
        <FormattingToolbar className="w-fit gap-1 rounded-full border border-border bg-popover p-1 shadow-md [&_button]:rounded-full" />
        <Editor.Content aria-label="Restyled formatting toolbar" />
      </div>
    </Editor.Root>
  );
}
