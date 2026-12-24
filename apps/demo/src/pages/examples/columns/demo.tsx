import { columns } from "@editor-components/columns";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { BlockHandle } from "@/components/ui/block-handle";
import { ColumnControls } from "@/components/ui/column-controls";
import { SlashMenu } from "@/components/ui/slash-menu";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, columns());

const content = `
  <div data-node="column_list">
    <div data-node="column"><h3>Drag</h3><p>Point at the line between the columns, then drag it to share the row.</p></div>
    <div data-node="column"><h3>Drop</h3><p>Drag a block by its handle past another block's side to put them side by side.</p></div>
  </div>
  <p>Drag this line to the right of the one below.</p>
  <p>Or type / and choose 3 columns.</p>
`;

export function ColumnsDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Columns demo" className="w-full max-w-xl pl-12" />
      <BlockHandle />
      <ColumnControls />
      <SlashMenu />
    </Editor.Root>
  );
}
