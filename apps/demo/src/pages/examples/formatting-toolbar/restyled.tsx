import { defineBasicExtension } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import type { CSSProperties } from "react";
import { FormattingToolbar } from "@/components/ui/formatting-toolbar";

const extension = defineBasicExtension();

// Tokens on an element restyle the toolbar inside it and nothing else on the page.
const roundToolbar = {
  "--editor-toolbar-button-size": "2.25rem",
  "--editor-toolbar-button-radius": "9999px",
  "--editor-toolbar-gap": "0.25rem",
  "--editor-toolbar-hover": "light-dark(#e0e7ff, #312e81)",
  "--editor-toolbar-active": "light-dark(#4338ca, #a5b4fc)",
} as CSSProperties;

export function RestyledToolbar() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>The same toolbar with round buttons and an accent: select text and try it.</p>">
      <div style={roundToolbar} className="flex w-full max-w-xl flex-col gap-4">
        <FormattingToolbar className="w-fit rounded-full border border-editor-menu-border bg-editor-menu-background p-1 shadow-editor-menu" />
        <Editor.Content aria-label="Restyled formatting toolbar" />
      </div>
    </Editor.Root>
  );
}
