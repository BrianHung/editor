import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, keepFocus, useCommand, useEditorState } from "@editor-components/react";
import { table as tables, type TableAxis } from "@editor-components/table";
import type { EditorState } from "prosemirror-state";
import { Button } from "@/components/ui/button";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, tables());

const content = `
  <table>
    <tr><td>Plan</td><td>Seats</td><td>Price</td></tr>
    <tr><td>Starter</td><td>3</td><td>$0</td></tr>
    <tr><td>Team</td><td>20</td><td>$12</td></tr>
  </table>
`;

/** The table around the cursor and whether its first row and column are headers, or null outside one. */
function tableAtCursor(state: EditorState) {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const table = $from.node(depth);
    if (table.type.name !== "table") continue;
    const header = (cell: { type: { name: string } } | null | undefined) => cell?.type.name === "table_header";
    const firstRow = table.firstChild;
    let column = true;
    table.forEach((row) => {
      column &&= header(row.firstChild);
    });
    let row = true;
    firstRow?.forEach((cell) => {
      row &&= header(cell);
    });
    return { pos: $from.before(depth), row, column };
  }
  return null;
}

function HeaderSwitches() {
  const table = useEditorState(tableAtCursor);
  const run = useCommand();
  const toggle = (axis: TableAxis) => table && run(tables.toggleHeaderAt(table.pos, axis));
  return (
    <div className="flex gap-2">
      {(["row", "column"] as const).map((axis) => (
        <Button
          key={axis}
          variant="outline"
          size="sm"
          disabled={!table}
          aria-pressed={table?.[axis] ?? false}
          onMouseDown={keepFocus()}
          onClick={() => toggle(axis)}
        >
          Header {axis}
        </Button>
      ))}
    </div>
  );
}

export function TableHeaderSwitches() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <div className="flex w-full max-w-xl flex-col items-start gap-3 pt-4 pl-4">
        <HeaderSwitches />
        <Editor.Content aria-label="Plans" className="w-full" />
      </div>
    </Editor.Root>
  );
}
