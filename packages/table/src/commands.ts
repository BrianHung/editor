import type { Command } from "@editor-components/core";
import { insertParagraph } from "@editor-components/core/internal";
import { type EditorState, Selection, TextSelection } from "prosemirror-state";

/** Options for `table.insert`. */
export interface InsertTableOptions {
  rows: number;
  columns: number;
  /** The first row is header cells (`table_header`). Default false. */
  headerRow?: boolean | undefined;
}

/**
 * Insert a table of `rows` and `columns` in place of the empty line the cursor is on, or after the line
 * or block the selection ends in, with the cursor in its first cell. Inside a list item or a column
 * it goes there, beside the line.
 */
export const insertTable =
  ({ rows, columns, headerRow = false }: InsertTableOptions): Command =>
  (state, dispatch) => {
    const { table, table_row, table_cell, table_header } = state.schema.nodes;
    if (!table || !table_row || !table_cell || !table_header || rows < 1 || columns < 1) return false;
    const $to = state.selection.$to;
    // The innermost line the selection ends in; none when a block is selected whole.
    let depth = $to.depth;
    while (depth > 0 && !$to.node(depth).isTextblock) depth--;
    const line = depth > 0 ? $to.node(depth) : null;
    // An empty line it may take the place of (not a page's title, which must stay first).
    const empty = !!line && line.content.size === 0 && $to.node(depth - 1).canReplaceWith($to.index(depth - 1), $to.index(depth - 1) + 1, table);
    const from = !line ? state.selection.to : empty ? $to.before(depth) : $to.after(depth);
    const $at = state.doc.resolve(from);
    if (!$at.parent.canReplaceWith($at.index(), $at.index() + (empty ? 1 : 0), table)) return false;
    if (!dispatch) return true;
    const made = table.create(
      null,
      Array.from({ length: rows }, (_, row) =>
        table_row.create(
          null,
          Array.from({ length: columns }, () => (headerRow && row === 0 ? table_header : table_cell).create()),
        ),
      ),
    );
    const tr = state.tr.replaceWith(from, empty ? $to.after(depth) : from, made);
    // The cursor goes in the first cell, ready to type: table, row and cell each open one position.
    dispatch(tr.setSelection(TextSelection.create(tr.doc, from + 3)).scrollIntoView());
    return true;
  };

/** The table the cursor is in, and where it is: in the table's last row, and at the end of its last cell. */
export function tableEnd(state: EditorState) {
  const { $head, empty } = state.selection;
  if (!empty) return null;
  for (let depth = $head.depth; depth > 2; depth--) {
    if ($head.node(depth - 2).type.spec.tableRole !== "table") continue;
    const table = $head.node(depth - 2);
    const lastRow = $head.index(depth - 2) === table.childCount - 1;
    const lastCell = lastRow && $head.index(depth - 1) === $head.node(depth - 1).childCount - 1;
    const atEnd = lastCell && $head.pos === $head.end(depth) && $head.depth === depth;
    return { after: $head.after(depth - 2), lastRow, atEnd };
  }
  return null;
}

/**
 * Leave the table the cursor is in for the block after it, or, when nothing follows it, a new
 * paragraph after it.
 */
export const exitTable: Command = (state, dispatch) => {
  const at = tableEnd(state);
  if (!at) return false;
  const $after = state.doc.resolve(at.after);
  const next = $after.nodeAfter ? Selection.findFrom($after, 1) : null;
  if (next) {
    dispatch?.(state.tr.setSelection(next).scrollIntoView());
    return true;
  }
  return insertParagraph(at.after)(state, dispatch);
};
