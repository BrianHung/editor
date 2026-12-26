import { basicSetup } from "@editor-components/basic";
import { Editor, useCommand } from "@editor-components/react";
import { table as tables } from "@editor-components/table";
import { table } from "@editor-components/table/react";
import { Button } from "@/components/ui/button";
import { TableControls } from "@/components/ui/table-controls";
import { editorText } from "@/components/editor-text";

const extension = [basicSetup(), editorText, table()];

const content = `
  <table>
    <tr><th>Milestone</th><th>Owner</th><th>Due</th></tr>
    <tr><td>Design review</td><td>Ada</td><td>May 2</td></tr>
    <tr><td>Beta</td><td>Grace</td><td>May 16</td></tr>
  </table>
  <p></p>
`;

function InsertTable() {
  const run = useCommand();
  return (
    <Button variant="outline" size="sm" onClick={() => run(tables.insert({ rows: 3, columns: 3, headerRow: true }))}>
      Insert table
    </Button>
  );
}

export function TableDemo() {
  return (
    <Editor.Root extensions={extension} defaultContent={content}>
      <div className="flex w-full max-w-xl flex-col items-start gap-4 pt-4 pl-4">
        <Editor.Content aria-label="Table demo" className="w-full" />
        <InsertTable />
      </div>
      <TableControls />
    </Editor.Root>
  );
}
