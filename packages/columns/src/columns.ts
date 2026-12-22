import { deleteBackward, keymap, nodeSpecs, plugins, Prec, union, type Command } from "@editor-components/core";
import { blockType, hasTitle } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { insertColumns, wrapInColumns, placeBeside, setColumnWidths, column, columnList, removeBlocks, columnWidthOf } from "./commands";
import { columnsCorrection, columnsPlugin, columnWidthsPreviewOf, previewColumnWidths } from "./plugin";
import type { Node, ResolvedPos } from "prosemirror-model";
import { NodeSelection, Selection, TextSelection } from "prosemirror-state";
import { arrowIsForward } from "@editor-components/core/internal";
import { container, markdownRules, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";

type Dir = "up" | "down" | "left" | "right";

/** The depth of the innermost column around a position, or 0. */
function columnDepth($pos: ResolvedPos): number {
  for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.name === "column") return d;
  return 0;
}

/**
 * Arrows go through columns in reading order: past the end of a column's last line to the start
 * of the next column, and back before its first line to the end of the one before, rather than
 * out of the row by where the lines sit on screen.
 */
const arrow =
  (dir: Dir): Command =>
  (state, dispatch, view) => {
    const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
    if (!$cursor) return false;
    const depth = columnDepth($cursor);
    if (!depth) return false;
    const forward = arrowIsForward(view, dir, $cursor.pos);
    const atEdge = forward ? $cursor.parentOffset === $cursor.parent.content.size : $cursor.parentOffset === 0;
    if (view ? !view.endOfTextblock(dir, state) : !atEdge) return false;
    // Another line in this column, in that direction: the browser goes there itself.
    const line = forward ? $cursor.after() : $cursor.before();
    const next = Selection.findFrom(state.doc.resolve(line), forward ? 1 : -1, true);
    if (next && next.from > $cursor.start(depth) && next.to < $cursor.end(depth)) return false;
    const out = Selection.findFrom(state.doc.resolve(forward ? $cursor.after(depth) : $cursor.before(depth)), forward ? 1 : -1, true);
    if (!out) return false;
    dispatch?.(state.tr.setSelection(out).scrollIntoView());
    return true;
  };

/** Whether `line` is plain text this Backspace joins: a paragraph or a heading. */
const joins = (line: Node) => line.type === line.type.schema.nodes.paragraph || line.type === line.type.schema.nodes.heading;

/**
 * Where the column before the line at `$cursor` ends, when Backspace there joins the line to it: the
 * line is first in a column after another (`depth` is its column's), or right after a row. Null
 * otherwise.
 */
function columnBefore($cursor: ResolvedPos, depth: number): number | null {
  if (depth) return $cursor.index(depth - 1) > 0 ? $cursor.before(depth) - 1 : null;
  const index = $cursor.index($cursor.depth - 1);
  const before = index > 0 ? $cursor.node($cursor.depth - 1).child(index - 1) : null;
  return before?.type.name === "column_list" ? $cursor.before() - 2 : null;
}

/**
 * Backspace at the start of a column's first line joins the line to the end of the column before,
 * as it would join two lines on the page, and so does Backspace at the start of a line after a row,
 * to the row's last column. A column it leaves empty goes; a row left with one column gives way to
 * its blocks. Only a paragraph or heading, alone or in quotes and callouts, joins: a list item, a
 * to-do or a toggle heading is its own block's, whose Backspace makes it text where it is, as it
 * does anywhere else. In the first column there is no column before, so a heading first there is
 * the page's Backspace's (block keys turn it into text).
 *
 * The column before must end with a line that takes the line's content as it is (code takes no
 * bold); a column ending with anything else (a divider, a table, captioned code) has that block
 * selected instead, as Backspace after it on the page does.
 */
const columnBackspace: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor || $cursor.parentOffset > 0 || !joins($cursor.parent)) return false;
  const depth = columnDepth($cursor);
  const columnEnd = columnBefore($cursor, depth);
  if (columnEnd === null) return false;
  if (depth) {
    for (let d = depth; d < $cursor.depth; d++) if ($cursor.index(d) > 0 || (d > depth && hasTitle($cursor.node(d)))) return false;
    // The line goes with each wrapper it is all of. Where that would leave the next one up without
    // the block it must start with (a list item's title, with lines under it), its own Backspace runs.
    let d = $cursor.depth - 1;
    while (d > depth && $cursor.node(d).childCount === 1) d--;
    const wrapper = $cursor.node(d);
    if (d > depth && !wrapper.type.validContent(wrapper.content.cut(wrapper.child(0).nodeSize))) return false;
  }
  const line = $cursor.parent;
  // The last line of the column before, through the quotes and lists it ends with.
  let end = state.doc.resolve(columnEnd);
  while (end.nodeBefore && !end.nodeBefore.isTextblock && !end.nodeBefore.isLeaf && !end.nodeBefore.type.spec.isolating) end = state.doc.resolve(end.pos - 1);
  const target = end.nodeBefore;
  if (!target) return false;
  if (!target.isTextblock || !target.canReplace(target.childCount, target.childCount, line.content)) {
    const last = state.doc.resolve(columnEnd).nodeBefore;
    if (!last || !NodeSelection.isSelectable(last)) return false;
    dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, columnEnd - last.nodeSize)).scrollIntoView());
    return true;
  }
  if (dispatch) {
    const at = end.pos - 1;
    // The line goes first (it is after `at`, so `at` holds), then its words go on the line before.
    const tr = removeBlocks(state.tr, $cursor.before(), $cursor.after());
    tr.insert(at, line.content);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, at)).scrollIntoView());
  }
  return true;
};

/** The arrows in columns, in reading order: in right-to-left text ← goes on and → goes back. */
const columnKeys: Record<string, Command> = {
  ArrowUp: arrow("up"),
  ArrowLeft: arrow("left"),
  ArrowDown: arrow("down"),
  ArrowRight: arrow("right"),
};

const columnsMarkdown = markdownRules.of({
  containers: { column_list: true, column: true },
  nodes: {
    column_list: (state, node) => writeContainer(state, node, "columns", {}, (inner) => inner.renderContent(node)),
    column: (state, node) => writeContainer(state, node, "column", { width: columnWidthOf(node) }, (inner) => inner.renderContent(node)),
  },
  tokens: {
    container_columns: { block: "column_list" },
    container_column: {
      block: "column",
      getAttrs: (token) => {
        const width = Number(tokenAttrs(token).width);
        return { width: width > 0 && width <= 1 ? width : null };
      },
    },
  },
  plugins: [container("columns"), container("column")],
});

/**
 * Columns: `column_list`, a row of two or more `column`s of blocks, made by dropping a block past
 * another's side and laid out by `@editor-components/columns/styles.css`.
 */
export function columns() {
  return union(
    nodeSpecs.of({ column_list: columnList, column }),
    blockWidth({ type: "column_list" }),
    // Above the base keys, so arrows and Backspace at a column's edge come here first.
    Prec.high(union(plugins.of(columnsPlugin()), columnsCorrection, keymap.of(columnKeys), deleteBackward.handlers.of(columnBackspace))),
    ...[2, 3, 4, 5].map((count) =>
      blockType.of({
        id: `columns-${count}`,
        title: `${count} columns`,
        description: `Create ${count} columns of blocks.`,
        group: "layout",
        keywords: ["columns", "layout", "side"],
        icon: count === 2 ? "columns2" : "columns3",
        node: "column_list",
        insert: insertColumns(count),
        turnInto: wrapInColumns(count),
      }),
    ),
    columns.markdown,
  );
}

/**
 * Columns have no Markdown, so a row is a container of containers, its fence longer than theirs:
 * `::::columns`, then `:::column{width="0.5"}`, its blocks and `:::` for each column, then `::::`.
 * A renderer without containers shows the columns' blocks one after another.
 */
columns.markdown = columnsMarkdown;

/**
 * A row of `count` empty columns, in place of an empty line or after the block the cursor is in,
 * with the cursor in the first: the `/` menu's "2 columns".
 */
columns.insert = insertColumns;

/**
 * Move the blocks from `from` to `to` beside the block at `target`, on its `side`: the two become
 * a row of columns. When `target` is a column, the blocks become a new column beside it. A column
 * the blocks leave empty goes, and a row left with one column is unwrapped.
 */
columns.placeBeside = placeBeside;

/**
 * Set the shares of the columns of the row at `pos`, the selection's by default, in order; they are
 * scaled to sum to 1. Fails when they are those already, or when one isn't a positive number that
 * scales to at least `MIN_COLUMN_WIDTH`.
 */
columns.setWidths = setColumnWidths;

/**
 * The blocks the selection is in, as the first of `count` columns, the others empty: "Turn into
 * 2 columns". Not inside columns.
 */
columns.wrap = wrapInColumns;

/** The shares drawn on a row in place of its own, if any. */
columns.widthsPreviewOf = columnWidthsPreviewOf;

/**
 * Draw `widths` on the columns of the row at `pos`, the selection's by default, without changing the
 * document, as a resize does while it moves; null draws the row's own again. The next change to the
 * document ends it. Asking for what is already drawn dispatches nothing.
 */
columns.previewWidths = previewColumnWidths;
