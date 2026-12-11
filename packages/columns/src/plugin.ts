import { addEffects, changedMapping, changedRanges, defineEffect, effectOf, hasEffect, isRemoteTransaction } from "@editor-components/core";
import { type Node, Slice } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import { ReplaceAroundStep } from "prosemirror-transform";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { type ColumnSide, columnListDepth, placeBeside } from "./commands";
import { columnWidthOf } from "./schema";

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
  /** Another peer's edit changed a row, which may want repairs that the next edit made here does. */
  stale: boolean;
}

/** Where a dragged block would drop beside another, or nowhere (null). */
const setDrop = defineEffect<ColumnDrop | null>();
/** Widths shown on a row while it is resized, or null to show its own. */
const setPreview = defineEffect<ColumnsState["preview"]>();
/** On the transaction that repaired every row. */
const repaired = defineEffect<null>();

export const columnsKey = new PluginKey<ColumnsState>("columns");

/** The drop beside a block the pointer is over while a block is dragged, if there is one. */
export const columnDrop = (state: EditorState) => columnsKey.getState(state)?.drop ?? null;

/** Show widths on a row while it is resized, or `null` to show its own again. Changes no content. */
export const previewColumnWidths = (tr: Transaction, pos: number, widths: number[] | null) => addEffects(tr, setPreview.of(widths ? { pos, widths } : null));

/** How far past a block's left edge the pointer goes for a side drop; nearer, it drops above or below. */
const LEFT_EDGE = 40;
/** How far from the text, either side, a side drop still counts. */
const REACH = 160;

/** Whether a row of columns needs a repair: one column, inside another column, or widths that don't add up. */
function broken(doc: Node, list: Node, pos: number): "unwrap" | "widths" | null {
  if (list.childCount < 2 || columnListDepth(doc.resolve(pos))) return "unwrap";
  const widths = list.content.content.map(columnWidthOf);
  if (widths.every((w) => w === null)) return null;
  const sum = widths.reduce<number>((a, w) => a + (w ?? 0), 0);
  return widths.includes(null) || Math.abs(sum - 1) > 1e-3 ? "widths" : null;
}

/** Shares summing to 1: a column's `width` as given, and the rest of the row split among those with none. */
function filledWidths(list: Node): number[] {
  const widths = list.content.content.map(columnWidthOf);
  const given = widths.reduce<number>((a, w) => a + (w ?? 0), 0);
  const missing = widths.filter((w) => w === null).length;
  const share = missing && given < 1 ? (1 - given) / missing : 1 / widths.length;
  const raw = widths.map((w) => w ?? share);
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => Math.round((w / sum) * 1e4) / 1e4);
}

/**
 * Keep rows of columns whole after a change: a row left with one column gives way to its blocks,
 * a row inside a column is flattened into it, and widths are filled in to sum to 1. It looks at
 * `ranges`, or the whole document with `null`, and writes nothing to a document that is whole, so
 * two peers that both run it agree.
 */
function normalize(state: EditorState, ranges: readonly { from: number; to: number }[] | null): Transaction | null {
  const { column_list: type } = state.schema.nodes;
  if (!type) return null;
  const doc = state.doc;
  const unwrap = new Set<number>();
  const widths: number[] = [];
  const visit = (node: Node, pos: number) => {
    if (node.type !== type) return !node.isTextblock;
    const repair = broken(doc, node, pos);
    if (repair === "unwrap") unwrap.add(pos);
    else if (repair === "widths" && !widths.includes(pos)) widths.push(pos);
    return true;
  };
  if (!ranges) doc.descendants(visit);
  for (const { from, to } of ranges ?? []) {
    const a = Math.max(0, Math.min(from, doc.content.size));
    doc.nodesBetween(a, Math.min(doc.content.size, Math.max(to, a + 1)), visit);
  }
  if (!unwrap.size && !widths.length) return null;
  const tr = state.tr;
  for (const pos of widths) {
    const node = doc.nodeAt(pos);
    if (!node) continue;
    const shares = filledWidths(node);
    let at = pos + 1;
    node.forEach((col, _, i) => {
      if (col.attrs.width !== shares[i]) tr.setNodeAttribute(at, "width", shares[i]);
      at += col.nodeSize;
    });
  }
  // Inner rows first, so the outer ones' positions still hold.
  for (const pos of [...unwrap].sort((a, b) => b - a)) {
    const node = tr.doc.nodeAt(pos);
    if (node?.type !== type) continue;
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

/** Whether a range of `doc` holds a row of columns. */
function touchesRow(doc: Node, from: number, to: number): boolean {
  let found = false;
  doc.nodesBetween(Math.max(0, from), Math.min(doc.content.size, Math.max(to, from + 1)), (node) => {
    if (found || node.isTextblock) return false;
    if (node.type.name === "column_list" || node.type.name === "column") found = true;
    return !found;
  });
  return found;
}

/** The block a drag of the block handle carries: a whole block, selected. */
function draggedBlock(view: EditorView): { from: number; to: number } | null {
  const { selection } = view.state;
  if (!view.dragging?.move || !(selection instanceof NodeSelection) || !selection.node.isBlock) return null;
  return { from: selection.from, to: selection.to };
}

/** The screen box of the block at `pos`. */
const blockRect = (view: EditorView, pos: number) => {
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
    const rect = blockRect(view, offset);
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
      const r = blockRect(view, pos);
      if (r) columns.push({ pos, rect: r });
      pos += col.nodeSize;
    });
    const first = columns[0];
    const last = columns[columns.length - 1];
    if (!first || !last) return;
    if (x < first.rect.left - LEFT_EDGE) found = { pos: first.pos, side: "left" };
    else if (x > last.rect.right) found = { pos: last.pos, side: "right" };
    else
      columns.forEach((column, i) => {
        const next = columns[i + 1];
        if (next && x > column.rect.right && x < next.rect.left) found = { pos: column.pos, side: "right" };
      });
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
    this.view.dispatch(addEffects(this.view.state.tr, setDrop.of(drop)));
  }

  private over = (event: DragEvent) => {
    const { view } = this;
    if (view.isDestroyed) return;
    const block = view.editable ? draggedBlock(view) : null;
    const drop = block && findColumnDrop(view, event.clientX, event.clientY);
    const ok = drop && placeBeside({ from: block.from, to: block.to, target: drop.pos, side: drop.side })(view.state);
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
    placeBeside({ from: block.from, to: block.to, target: drop.pos, side: drop.side })(view.state, view.dispatch);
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
 * widths of a row being resized (`--editor-column-width` on its columns).
 */
export function columnsPlugin() {
  return new Plugin<ColumnsState>({
    key: columnsKey,
    state: {
      init: () => ({ drop: null, preview: null, stale: false }),
      apply(tr, prev, _before, state) {
        let { drop, preview, stale } = prev;
        if (tr.docChanged) {
          drop = null;
          if (preview) {
            const mapped = changedMapping(tr).mapResult(preview.pos, 1);
            preview = mapped.deleted ? null : { ...preview, pos: mapped.pos };
          }
          // Another peer's edit isn't repaired here as it arrives (its writer repairs its own), but
          // two edits that meet can leave a row to repair, which the next edit made here does.
          if (isRemoteTransaction(tr, state) && changedRanges([tr]).some(({ from, to }) => touchesRow(state.doc, from, to))) stale = true;
        }
        const dropped = effectOf(tr, setDrop);
        if (dropped !== undefined) drop = dropped;
        const previewed = effectOf(tr, setPreview);
        if (previewed !== undefined) preview = previewed;
        if (hasEffect(tr, repaired)) stale = false;
        return drop === prev.drop && preview === prev.preview && stale === prev.stale ? prev : { drop, preview, stale };
      },
    },
    appendTransaction(transactions, _old, state) {
      // Only the peer that made an edit repairs after it.
      const local = (tr: Transaction) => tr.docChanged && !isRemoteTransaction(tr, state);
      if (!transactions.some(local)) return null;
      const stale = columnsKey.getState(state)?.stale;
      const tr = normalize(state, stale ? null : changedRanges(transactions, local));
      return tr || stale ? addEffects(tr ?? state.tr, repaired.of(null)) : null;
    },
    view: (view) => new DropBeside(view),
    props: {
      // So ProseMirror leaves a drop this plugin took (and prevented) alone.
      handleDOMEvents: { drop: (_view, event) => event.defaultPrevented },
      decorations(state) {
        const { drop = null, preview = null } = columnsKey.getState(state) ?? {};
        const decorations: Decoration[] = [];
        const node = drop && state.doc.nodeAt(drop.pos);
        if (drop && node) decorations.push(Decoration.node(drop.pos, drop.pos + node.nodeSize, { "data-column-drop": drop.side }));
        const list = preview && state.doc.nodeAt(preview.pos);
        if (preview && list?.type.name === "column_list") {
          let pos = preview.pos + 1;
          list.forEach((col, _, i) => {
            decorations.push(Decoration.node(pos, pos + col.nodeSize, { style: `--editor-column-width: ${preview.widths[i]}` }));
            pos += col.nodeSize;
          });
        }
        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      },
    },
  });
}
