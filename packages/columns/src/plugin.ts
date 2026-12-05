import { type Node, type ResolvedPos, Slice } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import { ReplaceAroundStep } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { type ColumnSide, placeBeside } from "./commands";

/** Where dragged blocks would go beside another block: what the drop indicator shows. */
export interface ColumnDrop {
  /** The block (or column) they go beside. */
  pos: number;
  side: ColumnSide;
}

interface ColumnsState {
  drop: ColumnDrop | null;
  /** Widths shown while a row is resized, before they are stored. */
  preview: { pos: number; widths: number[] } | null;
}

type Meta = { drop: ColumnDrop | null } | { preview: ColumnsState["preview"] };

export const columnsKey = new PluginKey<ColumnsState>("columns");

/** The drop beside a block the pointer is over while a block is dragged, if there is one. */
export const columnDrop = (state: EditorState) => columnsKey.getState(state)?.drop ?? null;

/** Show widths on a row while it is resized, or `null` to show its own again. Changes no content. */
export const previewColumnWidths = (tr: Transaction, pos: number, widths: number[] | null) =>
  tr.setMeta(columnsKey, { preview: widths ? { pos, widths } : null } satisfies Meta);

/** How far past a block's left edge the pointer goes for a side drop; nearer, it drops above or below. */
const LEFT_EDGE = 40;
/** How far from the text, either side, a side drop still counts. */
const REACH = 160;

/** The ranges a group of transactions changed, in the last one's document. */
function changedRanges(transactions: readonly Transaction[]): [number, number][] {
  let ranges: [number, number][] = [];
  for (const tr of transactions) {
    ranges = ranges.map(([from, to]) => [tr.mapping.map(from, -1), tr.mapping.map(to, 1)]);
    tr.mapping.maps.forEach((map, i) => {
      const rest = tr.mapping.slice(i + 1);
      map.forEach((_a, _b, from, to) => {
        ranges.push([rest.map(from, -1), rest.map(to, 1)]);
      });
    });
  }
  return ranges;
}

/**
 * Keep rows of columns whole after a change: a row left with one column gives way to its blocks,
 * a row inside a column is flattened into it, and a column with no width in a row whose others
 * have one gets an equal share.
 */
function normalize(state: EditorState, transactions: readonly Transaction[]): Transaction | null {
  const { column_list: list } = state.schema.nodes;
  if (!list) return null;
  const doc = state.doc;
  const unwrap = new Set<number>();
  const widths: number[] = [];
  for (const [from, to] of changedRanges(transactions)) {
    const a = Math.max(0, Math.min(from, doc.content.size));
    const b = Math.min(doc.content.size, Math.max(to, a + 1));
    doc.nodesBetween(a, b, (node, pos) => {
      if (node.type !== list) return !node.isTextblock;
      if (node.childCount < 2 || inList(doc.resolve(pos))) unwrap.add(pos);
      else if (node.content.content.some((c) => c.attrs.width === null) && node.content.content.some((c) => c.attrs.width !== null)) widths.push(pos);
      return true;
    });
  }
  if (!unwrap.size && !widths.length) return null;
  const tr = state.tr;
  for (const pos of widths) {
    const node = doc.nodeAt(pos)!;
    let at = pos + 1;
    node.forEach((col) => {
      if (col.attrs.width === null) tr.setNodeAttribute(at, "width", Math.round(1e4 / node.childCount) / 1e4);
      at += col.nodeSize;
    });
  }
  // Inner rows first, so the outer ones' positions still hold.
  for (const pos of [...unwrap].sort((a, b) => b - a)) {
    const node = tr.doc.nodeAt(pos);
    if (node?.type !== list) continue;
    if (node.childCount === 1) {
      // Lift the column's blocks out of the row and the column, keeping the cursor in them.
      const end = pos + node.nodeSize;
      tr.step(new ReplaceAroundStep(pos, end, pos + 2, end - 2, Slice.empty, 0, true));
    } else {
      // A row in a column: its columns' blocks, one after another.
      const blocks: Node[] = [];
      node.forEach((col) => {
        col.forEach((block) => {
          blocks.push(block);
        });
      });
      tr.replaceWith(pos, pos + node.nodeSize, blocks);
    }
  }
  return tr.docChanged ? tr : null;
}

/** The position is inside a row of columns. */
function inList($pos: ResolvedPos) {
  for (let d = 1; d <= $pos.depth; d++) if ($pos.node(d).type.name === "column_list") return true;
  return false;
}

/** The block a drag of the block handle carries: a whole block, selected. */
function draggedBlock(view: EditorView): { from: number; to: number } | null {
  const { selection } = view.state;
  if (!view.dragging?.move || !(selection instanceof NodeSelection) || !selection.node.isBlock) return null;
  return { from: selection.from, to: selection.to };
}

const rectOf = (view: EditorView, pos: number) => {
  const dom = view.nodeDOM(pos);
  return dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
};

/**
 * Where a block dropped at a point goes beside another: past the right edge of a block on the
 * page, or well past its left edge; in a row, beside the column the point is by.
 */
export function findColumnDrop(view: EditorView, x: number, y: number): ColumnDrop | null {
  const box = view.dom.getBoundingClientRect();
  if (y < box.top || y > box.bottom || x < box.left - REACH || x > box.right + REACH) return null;
  let found: ColumnDrop | null = null;
  view.state.doc.forEach((node, offset) => {
    if (found) return;
    const rect = rectOf(view, offset);
    if (!rect || y < rect.top || y > rect.bottom) return;
    if (node.type.name !== "column_list") {
      if (x > rect.right) found = { pos: offset, side: "right" };
      else if (x < rect.left - LEFT_EDGE) found = { pos: offset, side: "left" };
      return;
    }
    // In a row: beside the column whose edge the point is past, the gap counting for the one before it.
    let pos = offset + 1;
    const columns: { pos: number; rect: DOMRect }[] = [];
    node.forEach((col) => {
      const r = rectOf(view, pos);
      if (r) columns.push({ pos, rect: r });
      pos += col.nodeSize;
    });
    const first = columns[0];
    const last = columns[columns.length - 1];
    if (!first || !last) return;
    if (x < first.rect.left - LEFT_EDGE) found = { pos: first.pos, side: "left" };
    else if (x > last.rect.right) found = { pos: last.pos, side: "right" };
    else
      for (let i = 0; i < columns.length - 1; i++) {
        if (x > columns[i]!.rect.right && x < columns[i + 1]!.rect.left) found = { pos: columns[i]!.pos, side: "right" };
      }
  });
  return found;
}

/**
 * Listens to drags over the whole page, since a side drop is often in the margin beside the text,
 * where the editor sees no events. It takes them only while a block of this editor is dragged.
 */
class DropBeside implements PluginView {
  private readonly doc: Document;
  constructor(private readonly view: EditorView) {
    this.doc = view.dom.ownerDocument;
    this.doc.addEventListener("dragover", this.over, true);
    this.doc.addEventListener("drop", this.drop, true);
    this.doc.addEventListener("dragend", this.clear, true);
  }

  private set(drop: ColumnDrop | null) {
    const current = columnDrop(this.view.state);
    if (current?.pos === drop?.pos && current?.side === drop?.side) return;
    this.view.dispatch(this.view.state.tr.setMeta(columnsKey, { drop } satisfies Meta));
  }

  private over = (event: DragEvent) => {
    const { view } = this;
    if (view.isDestroyed) return;
    const block = view.editable ? draggedBlock(view) : null;
    const drop = block && findColumnDrop(view, event.clientX, event.clientY);
    const ok = drop && placeBeside(block.from, block.to, drop.pos, drop.side)(view.state);
    if (!ok || !drop) return this.set(null);
    // The drop is this editor's: no line between blocks, and the browser lets it drop here.
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    if (!columnDrop(view.state)) view.dom.dispatchEvent(new Event("dragleave"));
    this.set(drop);
  };

  private drop = (event: DragEvent) => {
    const { view } = this;
    const drop = columnDrop(view.state);
    const block = drop && draggedBlock(view);
    if (!drop || !block) return this.clear();
    // ProseMirror leaves a prevented drop alone; the handle still hears it end.
    event.preventDefault();
    view.dragging = null;
    this.set(null);
    placeBeside(block.from, block.to, drop.pos, drop.side)(view.state, view.dispatch);
    view.focus();
  };

  private clear = () => {
    if (!this.view.isDestroyed && columnDrop(this.view.state)) this.set(null);
  };

  destroy() {
    this.doc.removeEventListener("dragover", this.over, true);
    this.doc.removeEventListener("drop", this.drop, true);
    this.doc.removeEventListener("dragend", this.clear, true);
  }
}

/**
 * The plugin behind `defineColumns`: keeps rows whole, takes a dragged block dropped beside
 * another, and shows where it will go (`data-column-drop="left|right"` on that block) and the
 * widths of a row being resized (`--column-width` on its columns).
 */
export function columnsPlugin() {
  return new Plugin<ColumnsState>({
    key: columnsKey,
    state: {
      init: () => ({ drop: null, preview: null }),
      apply(tr, prev) {
        const meta = tr.getMeta(columnsKey) as Meta | undefined;
        let { drop, preview } = prev;
        if (tr.docChanged) {
          drop = null;
          if (preview) {
            const mapped = tr.mapping.mapResult(preview.pos, 1);
            preview = mapped.deleted ? null : { ...preview, pos: mapped.pos };
          }
        }
        if (meta && "drop" in meta) drop = meta.drop;
        if (meta && "preview" in meta) preview = meta.preview;
        return drop === prev.drop && preview === prev.preview ? prev : { drop, preview };
      },
    },
    appendTransaction: (transactions, _old, state) => (transactions.some((tr) => tr.docChanged) ? normalize(state, transactions) : null),
    view: (view) => new DropBeside(view),
    props: {
      // So ProseMirror leaves a drop this plugin took (and prevented) alone.
      handleDOMEvents: { drop: (_view, event) => event.defaultPrevented },
      decorations(state) {
        const { drop, preview } = columnsKey.getState(state)!;
        const decorations: Decoration[] = [];
        const node = drop && state.doc.nodeAt(drop.pos);
        if (drop && node) decorations.push(Decoration.node(drop.pos, drop.pos + node.nodeSize, { "data-column-drop": drop.side }));
        const list = preview && state.doc.nodeAt(preview.pos);
        if (preview && list?.type.name === "column_list") {
          let pos = preview.pos + 1;
          list.forEach((col, _, i) => {
            decorations.push(Decoration.node(pos, pos + col.nodeSize, { style: `--column-width: ${preview.widths[i]}` }));
            pos += col.nodeSize;
          });
        }
        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      },
    },
  });
}
