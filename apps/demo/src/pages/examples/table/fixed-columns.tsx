import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { defineTable } from "@editor-components/table";
import type { CSSProperties } from "react";

const extension = union(defineBasicExtension(), defineTable({ resizable: false }));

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
      <div style={{ "--editor-table-column-width": "120px" } as CSSProperties} className="w-full max-w-md pt-4 pl-4">
        <Editor.Content aria-label="Sales by month" />
      </div>
    </Editor.Root>
  );
}
