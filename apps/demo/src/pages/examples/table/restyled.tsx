import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { defineTable } from "@editor-components/table";
import type { CSSProperties } from "react";
import { TableControls } from "@/components/ui/table-controls";

const extension = union(defineBasicExtension(), defineTable());

const content = `
  <table>
    <tr><th>Task</th><th>Status</th></tr>
    <tr><td>Draft the spec</td><td>Done</td></tr>
    <tr><td>Review</td><td>In progress</td></tr>
  </table>
`;

// Tokens on an element restyle the tables inside it; the controls take the same accent.
const look = {
  "--editor-table-header-background": "light-dark(#eef2ff, #1e1b4b)",
  "--editor-table-header-foreground": "light-dark(#3730a3, #c7d2fe)",
  "--editor-table-header-font-weight": "500",
  "--editor-table-cell-padding": "0.5rem 0.75rem",
  "--editor-border": "light-dark(#c7d2fe, #3730a3)",
  "--editor-accent": "light-dark(#4f46e5, #818cf8)",
} as CSSProperties;

export function TableRestyled() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <div style={look} className="w-full max-w-xl pt-4 pl-4">
        <Editor.Content aria-label="Tasks" />
      </div>
      <TableControls />
    </Editor.Root>
  );
}
