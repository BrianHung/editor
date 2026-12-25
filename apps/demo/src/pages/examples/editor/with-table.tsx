import { basicSetup } from "@editor-components/basic";
import { table } from "@editor-components/table/react";
import { Editor } from "@/components/editor";
import { TableControls } from "@/components/ui/table-controls";

// A feature beside the setup, and its part inside the editor.
const extensions = [basicSetup(), table()];

export function EditorWithTable() {
  return (
    <Editor extensions={extensions} defaultContent="<p>Type /table for a table.</p>">
      <TableControls />
    </Editor>
  );
}
