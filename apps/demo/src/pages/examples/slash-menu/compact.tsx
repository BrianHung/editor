import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { placeholder } from "@editor-components/extensions/placeholder";
import { Editor, PortalContainerProvider } from "@editor-components/react";
import { type CSSProperties, useState } from "react";
import { SlashMenu } from "@/components/ui/slash-menu";

const extension = union(basicSetup(), placeholder({ text: "Type '/' for a compact menu" }));

// The editor's size tokens on an element, for smaller rows and icons, and a class that hides the
// rows' Markdown.
const compact = { "--editor-menu-item-height": "1.5rem", "--editor-icon-size": "0.875rem" } as CSSProperties;

export function CompactSlashMenu() {
  // The menu portals out of the editor, so the variables go on an element it portals into as well.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <div style={compact} className="w-full max-w-xl [&_[data-slot=slash-menu-markdown]]:hidden">
      <PortalContainerProvider container={container}>
        <Editor.Root extension={extension} defaultContent="<p>The same menu with small icons and no descriptions.</p><p></p>">
          <Editor.Content aria-label="Compact slash menu" className="min-h-24" />
          <SlashMenu />
        </Editor.Root>
      </PortalContainerProvider>
      <div ref={setContainer} />
    </div>
  );
}
