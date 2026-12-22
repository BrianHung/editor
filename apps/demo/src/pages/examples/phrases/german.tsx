import { basicSetup } from "@editor-components/basic";
import { blockIds } from "@editor-components/block-ids";
import { blockSelection } from "@editor-components/block-selection";
import { phrases, union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";
import { germanPhrases } from "./german-phrases";

const extension = union(basicSetup(), blockSelection(), blockIds(), phrases.of(germanPhrases));

/** A page in German: one phrases record translates the block handle, its menu and Turn into. */
export function GermanPageDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Ein Absatz auf Deutsch.</p>">
      <Editor.Content aria-label="Seitentext" className="w-full max-w-xl pl-12" />
      <BlockHandle />
    </Editor.Root>
  );
}
