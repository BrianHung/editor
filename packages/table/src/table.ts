import {
  type Command,
  indent,
  keymap,
  nodeSpecs,
  outdent,
  plugin,
  Prec,
  Facet,
  arrowIsForward,
  contentAttributes,
  isDOMElement,
  insertParagraph,
  mode,
  type Extension,
} from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { Fragment, type Node as PMNode, type Schema, Slice } from "prosemirror-model";
import { Plugin, Selection, TextSelection, type Transaction, type EditorState } from "prosemirror-state";
import {
  addRowAfter,
  columnResizing,
  columnResizingPluginKey,
  goToNextCell,
  isInTable,
  nextCell,
  selectionCell,
  tableEditing,
  tableNodes,
  CellSelection,
  TableMap,
} from "prosemirror-tables";
import { type EditorView, Decoration, DecorationSet } from "prosemirror-view";
import { previewPlugin, previewTableResize } from "./preview";
import { tableMarkdown } from "./markdown";
import {
  resizeTable,
  toggleTableHeader,
  appendTableLine,
  clearTableLine,
  deleteTableLine,
  duplicateTableLine,
  insertTableLine,
  selectTableLine,
} from "./lines";
import { COLUMN_WIDTH } from "./dom";
import { moveTableLine } from "./move";

/**
 * prosemirror-tables' editing plugin, whose repair of a table (`fixTables`, after an edit or a peer's
 * change) passes the mode's guard: it keeps the table well formed, so it isn't an edit of the person's.
 */
function tableEditingIn(): Plugin {
  const { spec } = tableEditing({ allowTableNodeSelection: true });
  const { appendTransaction: repair } = spec;
  return new Plugin({
    ...spec,
    appendTransaction(trs, oldState, state) {
      const tr = repair?.call(this, trs, oldState, state);
      return tr?.docChanged ? mode.allowDocChange(tr) : tr;
    },
  });
}

/**
 * A cell selection by name: each selected cell has `data-cell-selected`, and each on an edge of the
 * selected range says which, in `data-selection-edge` ("top left"), so a look can draw a ring around
 * the range. (prosemirror-tables' own `.selectedCell` class marks the same cells.)
 */
const selectionEdges = new Plugin({
  props: {
    decorations({ doc, selection }) {
      if (!(selection instanceof CellSelection)) return null;
      const table = selection.$anchorCell.node(-1);
      const start = selection.$anchorCell.start(-1);
      const map = TableMap.get(table);
      const range = map.rectBetween(selection.$anchorCell.pos - start, selection.$headCell.pos - start);
      const decorations: Decoration[] = [];
      for (const pos of map.cellsInRect(range)) {
        const cell = map.findCell(pos);
        const edges = [
          cell.top === range.top && "top",
          cell.bottom === range.bottom && "bottom",
          cell.left === range.left && "left",
          cell.right === range.right && "right",
        ].filter(Boolean);
        const node = table.nodeAt(pos);
        if (!node) continue;
        const attrs: Record<string, string> = { "data-cell-selected": "" };
        if (edges.length) attrs["data-selection-edge"] = edges.join(" ");
        decorations.push(Decoration.node(start + pos, start + pos + node.nodeSize, attrs));
      }
      return DecorationSet.create(doc, decorations);
    },
  },
});

const activeHandle = (state: EditorState) => {
  const at = columnResizingPluginKey.getState(state)?.activeHandle ?? -1;
  return at > -1 ? at : null;
};

/**
 * prosemirror-tables' column resizing, its parts by name: the editor says `data-column-resizing`
 * while the pointer is on a column's border, and the border's handle is
 * `[data-slot=column-resize-handle]`. The table is drawn by its view (`table()` from `/react`), not the plugin's.
 */
function columnResizingIn(cellMinWidth: number): Extension {
  const { spec } = columnResizing({ View: null, cellMinWidth, defaultCellMinWidth: COLUMN_WIDTH });
  // Its own `resize-cursor` class is left out: the editor's attributes say it, by name.
  const { attributes: _, ...props } = spec.props ?? {};
  return [
    plugin.of(
      new Plugin({
        ...spec,
        props: {
          ...props,
          decorations: (state) => {
            const at = activeHandle(state);
            return at === null ? null : resizeHandles(state, at);
          },
        },
      }),
    ),
    contentAttributes.of((state) => (activeHandle(state) === null ? {} : { "data-column-resizing": "" })),
  ];
}

/** The handle on each cell along the border at the right of the cell at `cellPos`, as prosemirror-tables draws them. */
function resizeHandles(state: EditorState, cellPos: number): DecorationSet {
  const $cell = state.doc.resolve(cellPos);
  const table = $cell.node(-1);
  if (!table || !$cell.nodeAfter) return DecorationSet.empty;
  const map = TableMap.get(table);
  const start = $cell.start(-1);
  // The cell's last column: the border is at its right.
  const col = map.findCell($cell.pos - start).right - 1;
  const dragging = !!columnResizingPluginKey.getState(state)?.dragging;
  const decorations: Decoration[] = [];
  for (let row = 0; row < map.height; row++) {
    const index = col + row * map.width;
    const at = map.map[index];
    const node = at === undefined ? null : table.nodeAt(at);
    if (at === undefined || !node) continue;
    // Once per cell: not again for a cell spanning past the border, or down from the row above.
    if (!((col === map.width - 1 || at !== map.map[index + 1]) && (row === 0 || at !== map.map[index - map.width]))) continue;
    if (dragging) decorations.push(Decoration.node(start + at, start + at + node.nodeSize, { "data-resizing": "" }));
    decorations.push(
      Decoration.widget(start + at + node.nodeSize - 1, (view) => {
        const handle = view.dom.ownerDocument.createElement("div");
        handle.setAttribute("data-slot", "column-resize-handle");
        return handle;
      }),
    );
  }
  return DecorationSet.create(state.doc, decorations);
}

/** How the table is drawn, for its view: `table()`'s options. */
export interface TableSettings {
  stickyHeader: boolean;
  minColumnWidth: number;
}

/** `table()`'s drawing options, which its view (`/react`'s) reads. The highest input wins. */
export const tableSettings = Facet.define<TableSettings, TableSettings>({
  name: "tableSettings",
  combine: (inputs) => inputs[0] ?? { stickyHeader: true, minColumnWidth: 32 },
});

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
const insertTable =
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
const exitTable: Command = (state, dispatch) => {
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

/** Elements that lay out as blocks, which an inline cell can't hold. */
const BLOCKS = "address, article, aside, blockquote, dd, div, dl, dt, figure, footer, h1, h2, h3, h4, h5, h6, header, li, ol, p, pre, section, ul";

/** Whether a DOM node is a block or holds one. */
const holdsBlocks = (node: Node): boolean => isDOMElement(node) && (node.matches(BLOCKS) || !!node.querySelector(BLOCKS));

/**
 * A cell's content as inline content: word processors and block editors wrap a cell's text in paragraphs,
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

// One object for every call, so adding the feature twice adds one spec. A cell is a textblock, so a
// gap cursor would take the line between two cells for a place to start one: rows allow none.
const tableSpecs = {
  table: nodes.table,
  table_row: { ...nodes.table_row, allowGapCursor: false },
  table_cell: nodes.table_cell,
  table_header: nodes.table_header,
};

// A cell's spans as React names them, which renders a page through react-prosemirror and warns at
// HTML's `colspan`; the DOM is the same, as an HTML attribute's name has no case.
const SPANS: Record<string, string> = { colspan: "colSpan", rowspan: "rowSpan" };

for (const name of ["table_cell", "table_header"] as const) {
  const spec = nodes[name];
  const rules = spec.parseDOM;
  if (rules) spec.parseDOM = rules.map((rule) => ({ ...rule, contentElement: cellContent }));
  const { toDOM } = spec;
  if (toDOM)
    spec.toDOM = (node) => {
      const out = toDOM(node);
      if (!Array.isArray(out)) return out;
      const [tag, attrs, ...rest] = out;
      if (attrs === null || typeof attrs !== "object" || Array.isArray(attrs)) return out;
      return [tag, Object.fromEntries(Object.entries(attrs).map(([key, value]) => [SPANS[key] ?? key, value])), ...rest];
    };
}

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

/** ↓ on the last line of the last row, and → at the end of the last cell (← in right-to-left text), leave the table. */
const arrowOut =
  (key: "down" | "left" | "right"): Command =>
  (state, dispatch, view) => {
    const at = tableEnd(state);
    if (!at || !(key === "down" ? at.lastRow : at.atEnd && arrowIsForward(view, key, state.selection.head))) return false;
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
 * header commands, and Tab between cells. `table()` from `@editor-components/table/react` draws
 * them: each in its scroll area, with its columns' widths and a header row kept in view.
 */
export function table({ resizable = true, minColumnWidth = 32, stickyHeader = true }: TableOptions = {}): Extension {
  return [
    nodeSpecs.of(tableSpecs),
    tableSettings.of({ stickyHeader, minColumnWidth }),
    Prec.high([
      // Before cell selection, so a press on a border resizes.
      resizable ? columnResizingIn(minColumnWidth) : [],
      // A table selected whole is a block (the block handle selects it so), not all its cells.
      plugin.of(tableEditingIn()),
      plugin.of(selectionEdges),
      plugin.of(new Plugin({ props: { transformPasted: intoCell, handleDrop: intoCellOnDrop } })),
      plugin.of(previewPlugin),
      indent.handler.of(tabAddingRows),
      outdent.handler.of(goToNextCell(-1)),
      keymap.of({ ArrowUp: arrowVertical(-1), ArrowDown: arrowVertical(1) }),
      keymap.of({ ArrowDown: arrowOut("down"), ArrowLeft: arrowOut("left"), ArrowRight: arrowOut("right") }),
    ]),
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
  ];
}

/**
 * Tables as GitHub's tables, the first row as the header. A line break in a cell is `<br>`, and
 * every `|` in a cell's Markdown is escaped (`writeCell`). What GitHub's tables can't hold is lost:
 * merged cells (written as the first cell and empty ones), column widths, a header column, a table
 * whose first row isn't a header (it becomes one), and columns' alignment.
 */
table.markdown = tableMarkdown;

/**
 * Add rows under the table at `tablePos` and columns at its right, or remove empty ones from its
 * end, in one undo step: what dragging its "+" bars does. A line with anything in it is never
 * removed, nor the first. False when nothing would change.
 */
table.resizeAt = resizeTable;

/**
 * Turn the header row (or column) of the table at `tablePos` on or off: the first line's cells
 * become prosemirror-tables' `table_header` cells, or `table_cell` again. The corner, in both lines,
 * stays a header while the other line is one.
 */
table.toggleHeaderAt = toggleTableHeader;

/**
 * Show what `table.resizeAt(tablePos, resize)` would do without doing it: rows and columns it adds are
 * drawn by the table's view, and empty ones it removes are hidden, while the document stays as it is. What
 * the "+" bars show while they are dragged. It is this editor's own state, so other peers see nothing
 * until `table.resizeAt` makes the change, which also ends the preview. `null` ends it without a change.
 */
table.previewResizeAt = previewTableResize;

/**
 * Insert a table of `rows` and `columns` in place of the empty line the cursor is on, or after the line
 * or block the selection ends in, with the cursor in its first cell. Inside a list item or a column
 * it goes there, beside the line.
 */
table.insert = insertTable;

/**
 * Leave the table the cursor is in for the block after it, or, when nothing follows it, a new
 * paragraph after it.
 */
table.exit = exitTable;

/** Add a row under the table at `tablePos`, or a column at its right. */
table.appendLineAt = appendTableLine;

/** Empty the cells of a row (or column) of the table at `tablePos`, as one undo step. */
table.clearLineAt = clearTableLine;

/** Delete a row (or column) of the table at `tablePos`, as one undo step. The only row or column can't be deleted. */
table.removeLineAt = deleteTableLine;

/** Copy a row (or column) of the table at `tablePos` in after itself, as one undo step. */
table.duplicateLineAt = duplicateTableLine;

/**
 * Insert an empty row (or column) before or after a line of the table at `tablePos`, as one undo
 * step, with the new line selected. A header row (or column) stays first: nothing goes in before it.
 */
table.insertLineAt = insertTableLine;

/**
 * Move a row or column of the table at `tablePos` so it is at `to`: after the line there when it
 * moves down (or right), before it when it moves up (or left). Merged cells move whole: a line a
 * merged cell spans moves with the lines it spans, and goes past the lines `to` is merged with. A
 * header row (or column) stays first: it doesn't move, and nothing moves before it.
 *
 * The lines are deleted and inserted again, steps that map, as prosemirror-tables' own `addRow` and
 * `removeRow` are, so another peer typing in the table keeps the typing anywhere but in the moved
 * lines. (prosemirror-tables' `moveTableRow` replaces the whole table, and throws with merged cells.)
 * The moved line is selected, and the move is its own undo step.
 */
table.moveLineAt = moveTableLine;

/** Select a whole row or column of the table at `tablePos`. */
table.selectLineAt = selectTableLine;
