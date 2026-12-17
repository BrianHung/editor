import { type Command, indent, keymap, nodeSpecs, nodeViews, outdent, plugins, Prec, union } from "@editor-components/core";
import { insertParagraph, isDOMElement } from "@editor-components/core/internal";
import { blockType } from "@editor-components/extensions/block-types";
import { Fragment, type Node as PMNode, type Schema, Slice } from "prosemirror-model";
import { type EditorState, Plugin, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { addRowAfter, columnResizing, goToNextCell, isInTable, nextCell, selectionCell, tableEditing, tableNodes } from "prosemirror-tables";
import type { EditorView } from "prosemirror-view";
import { previewPlugin } from "./preview";
import { selectionEdges } from "./selection";
import { TableView } from "./view";
import { tableMarkdown } from "./markdown";

export {
  appendTableLine,
  clearTableLine,
  deleteTableLine,
  duplicateTableLine,
  insertTableLine,
  resizeTable,
  selectTableLine,
  type TableAxis,
  type TableLine,
  type TableResize,
  toggleTableHeader,
} from "./lines";
export { moveTableLine } from "./move";
export {
  previewTableResize,
  type TableCellTag,
  type TablePreviewPart,
  type TableResizePreview,
} from "./preview";

/** Elements that lay out as blocks, which an inline cell can't hold. */
const BLOCKS = "address, article, aside, blockquote, dd, div, dl, dt, figure, footer, h1, h2, h3, h4, h5, h6, header, li, ol, p, pre, section, ul";
/** Whether a DOM node is a block or holds one. */
const holdsBlocks = (node: Node): boolean => isDOMElement(node) && (node.matches(BLOCKS) || !!node.querySelector(BLOCKS));

/**
 * A cell's content as inline content: Google Docs, Word and Notion wrap a cell's text in paragraphs,
 * which a cell of inline content can't hold, so each block's words become a line, joined by line
 * breaks. A cell of inline content already is read as it is.
 */
function cellContent(cell: HTMLElement): HTMLElement {
  if (!cell.querySelector(BLOCKS)) return cell;
  const doc = cell.ownerDocument;
  const out = doc.createElement("span");
  let lineEnded = false;
  const add = (node: Node) => {
    if (lineEnded && out.childNodes.length) out.append(doc.createElement("br"));
    lineEnded = false;
    out.append(node.cloneNode(true));
  };
  const walk = (parent: Element) => {
    const children = [...parent.childNodes];
    const blocks = children.map(holdsBlocks);
    // Among blocks, the white space between them is layout, not text.
    const amongBlocks = blocks.some(Boolean);
    children.forEach((child, i) => {
      if (blocks[i] && isDOMElement(child)) {
        lineEnded = true;
        walk(child);
        lineEnded = true;
      } else if (!(amongBlocks && child.nodeType === 3 && !child.textContent?.trim())) add(child);
    });
  };
  walk(cell);
  return out;
}

/** Whether a node is a table's cell, a header cell or a data cell. */
const isCell = (node: PMNode) => node.type.spec.tableRole === "cell" || node.type.spec.tableRole === "header_cell";

/**
 * Blocks as a cell, which holds inline content, takes them: their lines joined by line breaks, as
 * `cellContent` reads a cell's HTML, rather than the table being split around them. Null for content
 * that is inline already, for a table (prosemirror-tables pastes it into the cells), and for blocks
 * with no text (an image), which go in as any block does.
 */
function cellLines(slice: Slice, schema: Schema): Slice | null {
  if (slice.content.content.every((node) => node.isInline)) return null;
  let table = false;
  slice.content.descendants((node) => !(table ||= node.type.spec.tableRole === "table"));
  if (table) return null;
  const lines: Fragment[] = [];
  slice.content.descendants((node) => {
    if (!node.isTextblock) return true;
    // Code keeps its line breaks as text; a cell's lines are breaks.
    if (node.type.spec.code) for (const line of node.textContent.split("\n")) lines.push(line ? Fragment.from(schema.text(line)) : Fragment.empty);
    else lines.push(node.content);
    return false;
  });
  if (!lines.length) return null;
  const { hard_break } = schema.nodes;
  let content = Fragment.empty;
  lines.forEach((line, i) => {
    if (i) content = content.addToEnd(hard_break ? hard_break.create() : schema.text(" "));
    content = content.append(line);
  });
  return new Slice(content, 0, 0);
}

/**
 * Blocks pasted into a cell, as its lines (`cellLines`). ProseMirror runs this for a drag dropped in
 * the editor too, where the selection is the dragged content, not where it drops: `intoCellOnDrop`
 * reads the cell there.
 */
function intoCell(slice: Slice, view: EditorView): Slice {
  if (view.dragging || !isCell(view.state.selection.$from.parent)) return slice;
  return cellLines(slice, view.state.schema) ?? slice;
}

/** Blocks dropped into a cell go in as its lines, as pasted ones do. */
function intoCellOnDrop(view: EditorView, event: DragEvent, slice: Slice, moved: boolean): boolean {
  const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
  if (!at || !isCell(view.state.doc.resolve(at.pos).parent)) return false;
  const lines = cellLines(slice, view.state.schema);
  if (!lines) return false;
  const tr = view.state.tr;
  if (moved) tr.deleteSelection();
  const pos = tr.mapping.map(at.pos);
  const steps = tr.steps.length;
  tr.replaceRange(pos, pos, lines);
  // Through the lines going in alone: `pos` is past the deletion already.
  const end = tr.mapping.slice(steps).map(pos);
  view.dispatch(
    tr
      .setSelection(TextSelection.create(tr.doc, pos, end))
      .setMeta("uiEvent", "drop")
      .scrollIntoView(),
  );
  return true;
}

const nodes = tableNodes({ tableGroup: "block", cellContent: "inline*", cellAttributes: {} });
for (const name of ["table_cell", "table_header"] as const) {
  const rules = nodes[name].parseDOM;
  if (rules) nodes[name].parseDOM = rules.map((rule) => ({ ...rule, contentElement: cellContent }));
}

/** Options for `insertTable`. */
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

/** Tab in a table's last cell adds a row and moves into it, in one step. */
const tabAddingRows: Command = (state, dispatch) => {
  if (goToNextCell(1)(state, dispatch)) return true;
  if (!isInTable(state)) return false;
  if (!dispatch) return true;
  let added: Transaction | undefined;
  if (!addRowAfter(state, (tr) => (added = tr)) || !added) return false;
  // Into the added row's first cell, the first place after the cell Tab moves from (a cell
  // selection's last, as `goToNextCell` decides). Found in the step's own document: applying it to
  // the state would run other plugins' appended changes too.
  const $cell = selectionCell(state);
  const after = $cell.pos + ($cell.nodeAfter?.nodeSize ?? 0);
  const next = Selection.findFrom(added.doc.resolve(added.mapping.map(after)), 1, true);
  dispatch((next ? added.setSelection(next) : added).scrollIntoView());
  return true;
};

/** The table the cursor is in, and where it is: in the table's last row, and at the end of its last cell. */
function tableEnd(state: EditorState) {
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

/**
 * ↑ and ↓ on a cell's first or last line go to the cell above or below. prosemirror-tables does this
 * for cells of blocks, looking above the cursor's textblock for its cell; here a cell is the
 * textblock, so the key would fall to the browser, which goes to the next cell along the row.
 */
const arrowVertical =
  (dir: -1 | 1): Command =>
  (state, dispatch, view) => {
    const { $head, empty } = state.selection;
    if (!view || !empty || !isCell($head.parent) || !view.endOfTextblock(dir < 0 ? "up" : "down")) return false;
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
    return exitTable(state, dispatch);
  };

/** Options for `table`. */
export interface TableOptions {
  /** Columns can be resized by dragging the border at their right. Default true. */
  resizable?: boolean | undefined;
  /** The narrowest a dragged column gets, in pixels. Default 32. */
  minColumnWidth?: number | undefined;
  /** A header row stays in view while the rest of a long table scrolls under it. Default true. */
  stickyHeader?: boolean | undefined;
}

/**
 * Tables on prosemirror-tables' own model, with its cell selection, merging, column resizing and
 * header commands, and Tab between cells.
 */
export function table({ resizable = true, minColumnWidth = 32, stickyHeader = true }: TableOptions = {}) {
  // Column resizing makes the view as `new View(node, cellMinWidth, view)`.
  class View extends TableView {
    constructor(node: ConstructorParameters<typeof TableView>[0], _cellMinWidth: number, view: EditorView) {
      super(node, stickyHeader, view.dom.ownerDocument);
    }
  }
  return union(
    nodeSpecs.of({ table: nodes.table }),
    // A cell is a textblock, so a gap cursor would take the line between two cells for a place to
    // start one: rows allow none.
    nodeSpecs.of({ table_row: { ...nodes.table_row, allowGapCursor: false } }),
    nodeSpecs.of({ table_cell: nodes.table_cell, table_header: nodes.table_header }),
    // Resizing draws the table with its view, and comes before cell selection so a press on a border
    // resizes; without it, the same view still draws the table.
    resizable ? union() : nodeViews.of({ table: (node, view) => new View(node, minColumnWidth, view) }),
    Prec.high(
      union(
        resizable ? plugins.of(columnResizing({ View, cellMinWidth: minColumnWidth })) : union(),
        // A table selected whole is a block (the block handle selects it so), not all its cells.
        plugins.of(tableEditing({ allowTableNodeSelection: true })),
        plugins.of(selectionEdges),
        plugins.of(new Plugin({ props: { transformPasted: intoCell, handleDrop: intoCellOnDrop } })),
        plugins.of(previewPlugin),
        indent.handler(tabAddingRows),
        outdent.handler(goToNextCell(-1)),
        keymap.of({ ArrowUp: arrowVertical(-1), ArrowDown: arrowVertical(1) }),
        keymap.of({ ArrowDown: arrowOut("down"), ArrowRight: arrowOut("right") }),
      ),
    ),
    blockType.of({
      id: "table",
      title: "Table",
      description: "Add a simple table.",
      group: "block",
      keywords: ["grid"],
      icon: "table",
      node: "table",
      insert: insertTable({ rows: 3, columns: 3 }),
    }),
    table.markdown,
  );
}

/**
 * Tables as GitHub's tables, the first row as the header. A line break in a cell is `<br>`, and
 * every `|` in a cell's Markdown is escaped (`writeCell`). What GitHub's tables can't hold is lost:
 * merged cells (written as the first cell and empty ones), column widths, a header column, a table
 * whose first row isn't a header (it becomes one), and columns' alignment.
 */
table.markdown = tableMarkdown;
