import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { table } from "@editor-components/table";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, table({ resizable: false }));

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const content = `
  <table>
    <tr><th>Region</th>${months.map((m) => `<th>${m}</th>`).join("")}</tr>
    <tr><td>North</td>${months.map((_, i) => `<td>${120 + i * 7}</td>`).join("")}</tr>
    <tr><td>South</td>${months.map((_, i) => `<td>${98 + i * 5}</td>`).join("")}</tr>
  </table>
`;

export function TableFixedColumns() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      {/* Columns 120px wide, from a class: the table's own rule is in a layer under the utilities. */}
      <div className="w-full max-w-md pt-4 pl-4 [&_col]:w-30">
        <Editor.Content aria-label="Sales by month" />
      </div>
    </Editor.Root>
  );
}
