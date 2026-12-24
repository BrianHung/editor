import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { color } from "@editor-components/extensions/color";
import { Editor } from "@editor-components/react";
import { PaletteStyle, palette } from "@/components/ui/color-palette";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, color());

const names = Object.keys(palette);
const content = `<p>${names.map((name) => `<span data-color="${name}">${name}</span>`).join(" ")}</p><p>${names
  .map((name) => `<span data-background="${name}">${name}</span>`)
  .join(" ")}</p>`;

export function ColorPaletteDemo() {
  return (
    <>
      <PaletteStyle />
      <Editor.Root extension={extension} defaultContent={content}>
        <Editor.Content aria-label="Color palette demo" className="w-full max-w-xl" />
      </Editor.Root>
    </>
  );
}
