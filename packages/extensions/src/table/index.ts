import { defineCommands, defineKeymap, defineNodeSpec, definePlugin, union } from "@editor-components/core";
import { type Command, TextSelection } from "prosemirror-state";
import { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, goToNextCell, isInTable, tableEditing, tableNodes } from "prosemirror-tables";

const nodes = tableNodes({ tableGroup: "block", cellContent: "inline*", cellAttributes: {} });

/** Insert a table (3×3 by default) in place of an empty block, or after the current one, with the cursor in its first cell. */
const insertTable =
  ({ rows = 3, columns = 3 }: { rows?: number; columns?: number } = {}): Command =>
  (state, dispatch) => {
    const { table, table_row, table_cell } = state.schema.nodes;
    if (!table || !table_row || !table_cell) return false;
    if (!dispatch) return true;
    const $from = state.selection.$from;
    const block = $from.node(1);
    const at = block.isTextblock && block.content.size === 0 ? $from.before(1) : $from.after(1);
    const made = table.create(
      null,
      Array.from({ length: rows }, () =>
        table_row.create(
          null,
          Array.from({ length: columns }, () => table_cell.create()),
        ),
      ),
    );
    const tr = block.isTextblock && block.content.size === 0 ? state.tr.replaceWith(at, $from.after(1), made) : state.tr.insert(at, made);
    // The cursor goes in the first cell, ready to type: table, row and cell each open one position.
    dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 3)).scrollIntoView());
    return true;
  };

/** Tab in a table's last cell adds a row and moves into it. */
const tabAddingRows: Command = (state, dispatch, view) => {
  if (goToNextCell(1)(state, dispatch)) return true;
  if (!isInTable(state) || !view) return false;
  if (!addRowAfter(state, dispatch)) return false;
  goToNextCell(1)(view.state, view.dispatch);
  return true;
};

/**
 * Tables, as Notion has them: cells hold text, the first row reads as the header, Tab and
 * Shift+Tab move between cells and Tab from the last adds a row. No merged cells.
 */
export function defineTable() {
  return union(
    defineNodeSpec({ name: "table", ...nodes.table }),
    defineNodeSpec({ name: "table_row", ...nodes.table_row, content: "table_cell+" }),
    defineNodeSpec({ name: "table_cell", ...nodes.table_cell }),
    definePlugin(tableEditing()),
    defineKeymap({ Tab: tabAddingRows, "Shift-Tab": goToNextCell(-1) }),
    defineCommands({
      insertTable,
      addTableRowAfter: () => addRowAfter,
      addTableColumnAfter: () => addColumnAfter,
      deleteTableRow: () => deleteRow,
      deleteTableColumn: () => deleteColumn,
      deleteTable: () => deleteTable,
    }),
  );
}
