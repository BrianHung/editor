import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import { Editor, PortalContainerProvider } from "@editor-components/react";
import { type CSSProperties, useState } from "react";
import { SlashMenu } from "@/components/ui/slash-menu";

const extension = union(defineBasicExtension(), definePlaceholder({ text: "Type '/' for a compact menu" }));

const compact = {
  "--editor-menu-icon-size": "1.5rem",
  "--editor-menu-icon-glyph-size": "0.9rem",
  "--editor-menu-description-display": "none",
  "--editor-menu-markdown-display": "none",
  "--editor-menu-item-height": "1.5rem",
} as CSSProperties;

export function CompactSlashMenu() {
  // The menu portals out of the editor, so the tokens go on an element it portals into as well.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <div style={compact} className="w-full max-w-xl">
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
