import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useCommand } from "@editor-components/react";
import { defineTable, insertTable } from "@editor-components/table";
import { Button } from "@/components/ui/button";
import { TableControls } from "@/components/ui/table-controls";

const extension = union(defineBasicExtension(), defineTable());

const content = `
  <table>
    <tr><td><strong>Milestone</strong></td><td><strong>Owner</strong></td><td><strong>Due</strong></td></tr>
    <tr><td>Design review</td><td>Ada</td><td>May 2</td></tr>
    <tr><td>Beta</td><td>Grace</td><td>May 16</td></tr>
  </table>
  <p></p>
`;

function InsertTable() {
  const run = useCommand();
  return (
    <Button variant="outline" size="sm" onClick={() => run(insertTable({ rows: 3, columns: 3 }))}>
      Insert table
    </Button>
  );
}

export function TableDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <div className="flex w-full max-w-xl flex-col items-start gap-4 pt-4 pl-4">
        <Editor.Content aria-label="Table demo" className="w-full" />
        <InsertTable />
      </div>
      <TableControls />
    </Editor.Root>
  );
}
