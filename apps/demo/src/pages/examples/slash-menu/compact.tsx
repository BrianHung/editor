import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { placeholder } from "@editor-components/extensions/placeholder";
import { Editor, PortalContainerProvider } from "@editor-components/react";
import { useState } from "react";
import { SlashMenu } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, placeholder({ text: "Type '/' for a compact menu" }));

// Classes on an element the menu portals into: smaller rows and icons, and no Markdown on the rows.
const compact = "w-full max-w-xl [&_[data-slot=editor-menu-item]]:min-h-6 [&_[data-slot=editor-menu-icon]]:size-3.5 [&_[data-slot=slash-menu-markdown]]:hidden";

export function CompactSlashMenu() {
  // The menu portals out of the editor, so the classes go on an element it portals into as well.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  return (
    <div className={compact}>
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
