import {
  defineKeymap,
  defineNodes,
  defineNodeViews,
  definePlugin,
  indent,
  insertParagraph,
  outdent,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { type Command, Plugin, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { addRowAfter, CellSelection, columnResizing, goToNextCell, isInTable, nextCell, tableEditing, tableNodes } from "prosemirror-tables";
import { previewPlugin } from "./preview";
import { TableView } from "./view";

export {
  appendTableLine,
  moveTableLine,
  resizeTable,
  selectTableLine,
  type TableAxis,
  type TableLine,
  type TableLineAction,
  type TableResize,
  actOnTableLine,
  toggleTableHeader,
} from "./lines";
export {
  previewTableResize,
  type TableCellTag,
  type TablePreviewPart,
  type TablePreviewWidget,
  type TableResizePreview,
  tablePreviewWidget,
  tableResizePreviewOf,
} from "./preview";

/** Elements that lay out as blocks, which an inline cell can't hold. */
const BLOCK = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGURE|FOOTER|H[1-6]|HEADER|LI|OL|P|PRE|SECTION|UL)$/;
const isBlock = (node: Node): boolean => node instanceof Element && BLOCK.test(node.tagName);

/**
 * A cell's content as inline content: Google Docs, Word and Notion wrap a cell's text in paragraphs,
 * which a cell of inline content can't hold, so each block's words become a line, joined by line
 * breaks. A cell of inline content already is read as it is.
 */
function cellContent(cell: HTMLElement): HTMLElement {
  if (![...cell.querySelectorAll("*")].some(isBlock)) return cell;
  const doc = cell.ownerDocument;
  const out = doc.createElement("span");
  let lineEnded = false;
  const add = (node: Node) => {
    if (lineEnded && out.childNodes.length) out.append(doc.createElement("br"));
    lineEnded = false;
    out.append(node.cloneNode(true));
  };
  const walk = (parent: Element) => {
    const blocks = [...parent.childNodes].some((child) => isBlock(child) || (child instanceof Element && [...child.querySelectorAll("*")].some(isBlock)));
    for (const child of parent.childNodes) {
      const holdsBlocks = child instanceof Element && (isBlock(child) || [...child.querySelectorAll("*")].some(isBlock));
      if (holdsBlocks) {
        lineEnded = true;
        walk(child);
        lineEnded = true;
      } else if (!(blocks && child.nodeType === 3 && !child.textContent?.trim())) add(child);
    }
  };
  walk(cell);
  return out;
}

const nodes = tableNodes({ tableGroup: "block", cellContent: "inline*", cellAttributes: {} });
for (const name of ["table_cell", "table_header"] as const) {
  nodes[name].parseDOM = nodes[name].parseDOM?.map((rule) => ({ ...rule, contentElement: cellContent }));
}

/** Options for `insertTable`. */
export interface InsertTableOptions {
  /** Default 3. */
  rows?: number;
  /** Default 3. */
  columns?: number;
  /** The first row is header cells (`table_header`). Default false. */
  headerRow?: boolean;
}

/**
 * Insert a table (3×3 by default) in place of the empty line the cursor is on, or after the line
 * or block the selection ends in, with the cursor in its first cell. Inside a list item or a column
 * it goes there, beside the line.
 */
export const insertTable =
  ({ rows = 3, columns = 3, headerRow = false }: InsertTableOptions = {}): Command =>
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

/** Tab in a table's last cell adds a row and moves into it, in one step. */
const tabAddingRows: Command = (state, dispatch) => {
  if (goToNextCell(1)(state, dispatch)) return true;
  if (!isInTable(state)) return false;
  let added: Transaction | undefined;
  if (!addRowAfter(state, (tr) => (added = tr)) || !added) return false;
  if (!dispatch) return true;
  // Into the added row's first cell, the first place after the cell the cursor is in. Found in the
  // step's own document: applying it to the state would run other plugins' appended changes too.
  const { $head } = state.selection;
  let depth = $head.depth;
  while (depth > 0 && !String($head.node(depth).type.spec.tableRole).includes("cell")) depth--;
  const next = Selection.findFrom(added.doc.resolve(added.mapping.map($head.after(depth))), 1, true);
  dispatch((next ? added.setSelection(next) : added).scrollIntoView());
  return true;
};

/** The table the cursor is in, and where it is: in the table's last row, and at the end of its last cell. */
function tableEnd(state: Parameters<Command>[0]) {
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
export const exitTable = (): Command => (state, dispatch) => {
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

/**
 * ↑ and ↓ on a cell's first or last line go to the cell above or below. prosemirror-tables does this
 * for cells of blocks, looking above the cursor's textblock for its cell; here a cell is the
 * textblock, so the key would fall to the browser, which goes to the next cell along the row.
 */
const arrowVertical =
  (dir: -1 | 1): Command =>
  (state, dispatch, view) => {
    const { $head, empty } = state.selection;
    const role = $head.parent.type.spec.tableRole;
    if (!view || !empty || (role !== "cell" && role !== "header_cell") || !view.endOfTextblock(dir < 0 ? "up" : "down")) return false;
    const $next = nextCell(state.doc.resolve($head.before()), "vert", dir);
    const cell = $next?.nodeAfter;
    if (!$next || !cell) return false;
    // Into the cell's last line going up, its first going down, as from one line to the next.
    const at = dir < 0 ? $next.pos + cell.nodeSize - 1 : $next.pos + 1;
    dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, at)).scrollIntoView());
    return true;
  };

/** ↓ on the last line of the last row, and → at the end of the last cell, leave the table. */
const arrowOut =
  (key: "down" | "right"): Command =>
  (state, dispatch, view) => {
    const at = tableEnd(state);
    if (!at || !(key === "down" ? at.lastRow : at.atEnd)) return false;
    if (key === "down" && view && !view.endOfTextblock("down")) return false;
    return exitTable()(state, dispatch);
  };

/**
 * A click while cells are selected puts the cursor where it lands, as the click ends.
 *
 * A cell selection hides the browser's own, so the browser's caret is somewhere the editor no longer
 * shows, and ProseMirror learns of a click only from the `selectionchange` that follows it, a task
 * later. Until then the cells stay selected: a key pressed in between acts on them, and a render that
 * writes the selection back to the page in between (any transaction does) puts the caret back where
 * the cells are, so the click never moves the selection at all. Setting it on the click itself
 * leaves nothing to race.
 */
const clickLeavesCells = new Plugin({
  props: {
    handleClick(view, pos, event) {
      if (!(view.state.selection instanceof CellSelection) || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return false;
      const $pos = view.state.doc.resolve(pos);
      if (!$pos.parent.inlineContent) return false;
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)).setMeta("pointer", true));
      return true;
    },
  },
});

/** Options for `defineTable`. */
export interface TableOptions {
  /** Columns can be resized by dragging the border at their right. Default true. */
  resizable?: boolean;
  /** The narrowest a dragged column gets, in pixels. Default 32. */
  minColumnWidth?: number;
  /** A header row stays in view while the rest of a long table scrolls under it. Default true. */
  stickyHeader?: boolean;
}

/**
 * Tables on prosemirror-tables' own model: `table`, `table_row`, `table_cell` and `table_header`,
 * with its cell selection, merging, column resizing and header commands (`toggleHeaderRow`,
 * `toggleHeaderColumn`, `toggleHeaderCell`). Cells hold text. Tab and Shift+Tab move between cells,
 * and Tab in the last cell adds a row. ↓ in the last row and → at the end of the last cell leave
 * the table (`exitTable`). The keys and cell selection run at high priority, so Tab in a cell moves
 * between cells before a list or code block's Tab sees it.
 *
 * Each table is drawn in a scroll area, `<div data-table>`, its columns `--editor-table-column-width`
 * wide until one is dragged by its right border (kept in its cells' `colwidth`). A header row stays
 * at the top while a long table scrolls under it.
 */
export function defineTable({ resizable = true, minColumnWidth = 32, stickyHeader = true }: TableOptions = {}) {
  // Column resizing makes the view as `new View(node, cellMinWidth, view)`.
  class View extends TableView {
    constructor(node: ConstructorParameters<typeof TableView>[0]) {
      super(node, stickyHeader);
    }
  }
  return union(
    defineNodes({ table: nodes.table }),
    // A cell is a textblock, so a gap cursor would take the line between two cells for a place to
    // start one: rows allow none.
    defineNodes({ table_row: { ...nodes.table_row, allowGapCursor: false } }),
    defineNodes({ table_cell: nodes.table_cell, table_header: nodes.table_header }),
    // Resizing draws the table with its view, and comes before cell selection so a press on a border
    // resizes; without it, the same view still draws the table.
    resizable ? union() : defineNodeViews({ table: (node) => new View(node) }),
    withPriority(
      union(
        resizable ? definePlugin(columnResizing({ View, cellMinWidth: minColumnWidth })) : union(),
        definePlugin(tableEditing()),
        definePlugin(clickLeavesCells),
        definePlugin(previewPlugin),
        indent.handler(tabAddingRows),
        outdent.handler(goToNextCell(-1)),
        defineKeymap({ ArrowUp: arrowVertical(-1), ArrowDown: arrowVertical(1) }),
        defineKeymap({ ArrowDown: arrowOut("down"), ArrowRight: arrowOut("right") }),
      ),
      Priority.high,
    ),
  );
}
