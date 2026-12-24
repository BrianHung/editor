import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { table } from "@editor-components/table";
import type { CSSProperties } from "react";
import { TableControls } from "@/components/ui/table-controls";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, table());

const content = `
  <table>
    <tr><th>Task</th><th>Status</th></tr>
    <tr><td>Draft the spec</td><td>Done</td></tr>
    <tr><td>Review</td><td>In progress</td></tr>
  </table>
`;

// shadcn's variables on an element restyle the tables inside it (--border for the rules, --primary
// for the controls' accent); the header row and the cells' room are classes'.
const look = { "--border": "light-dark(#c7d2fe, #3730a3)", "--primary": "light-dark(#4f46e5, #818cf8)" } as CSSProperties;

export function TableRestyled() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <div
        style={look}
        className="w-full max-w-xl pt-4 pl-4 [&_td]:px-3 [&_td]:py-2 [&_th]:bg-[light-dark(#eef2ff,#1e1b4b)] [&_th]:px-3 [&_th]:py-2 [&_th]:font-medium [&_th]:text-[light-dark(#3730a3,#c7d2fe)]"
      >
        <Editor.Content aria-label="Tasks" />
      </div>
      <TableControls />
    </Editor.Root>
  );
}
