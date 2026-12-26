import { type Command, correction, StateEffect, changedRanges, mode, skipHistory, decorationAttributesOf } from "@editor-components/core";
import { isRemoteTransaction, isHistoryTransaction } from "@editor-components/core/binding";
import { type EditorState, NodeSelection, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { placeBeside, rowAt, type ColumnDrop, findColumnDrop, columnListDepth, columnWidthOf } from "./commands";
import { type Node, Slice } from "prosemirror-model";
import { ReplaceAroundStep } from "prosemirror-transform";

/** What a row needs: unwrapping (one column, or inside a column), its widths filled in, or nothing. */
function repairOf(doc: Node, row: Node, pos: number): "unwrap" | "widths" | null {
  if (row.childCount < 2 || columnListDepth(doc.resolve(pos))) return "unwrap";
  const widths = row.children.map(columnWidthOf);
  if (widths.every((w) => w === null)) return null;
  const sum = widths.reduce<number>((a, w) => a + (w ?? 0), 0);
  return widths.includes(null) || Math.abs(sum - 1) > 1e-3 ? "widths" : null;
}

/** Shares summing to 1: each column's `width`, the rest of the row split among those with none. */
function filledWidths(row: Node): number[] {
  const widths = row.children.map(columnWidthOf);
  const given = widths.reduce<number>((a, w) => a + (w ?? 0), 0);
  const missing = widths.filter((w) => w === null).length;
  const share = missing && given < 1 ? (1 - given) / missing : 1 / widths.length;
  const raw = widths.map((w) => w ?? share);
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => Math.round((w / sum) * 1e4) / 1e4);
}

/**
 * Repair the rows of `tr`'s document in `ranges` (or every row, for `null`), adding the steps to
 * `tr`: a row of one column gives way to its blocks, a row in a column is flattened into it, and
 * widths are filled in to sum to 1. Adds nothing when every row is whole, so two peers running it
 * agree. Returns whether it added steps.
 */
function repairRows(tr: Transaction, ranges: readonly { from: number; to: number }[] | null): boolean {
  const type = tr.doc.type.schema.nodes.column_list;
  if (!type) return false;
  const { doc } = tr;
  const steps = tr.steps.length;
  const unwrap = new Set<number>();
  const widths = new Set<number>();
  const visit = (node: Node, pos: number) => {
    if (node.type !== type) return !node.isTextblock;
    const repair = repairOf(doc, node, pos);
    if (repair === "unwrap") unwrap.add(pos);
    else if (repair === "widths") widths.add(pos);
    return true;
  };
  if (!ranges) doc.descendants(visit);
  else
    for (const { from, to } of ranges) {
      const a = Math.max(0, Math.min(from, doc.content.size));
      doc.nodesBetween(a, Math.min(doc.content.size, Math.max(to, a + 1)), visit);
    }
  if (!unwrap.size && !widths.size) return false;

  for (const pos of widths) {
    const row = doc.nodeAt(pos);
    if (!row) continue;
    const shares = filledWidths(row);
    let at = pos + 1;
    row.forEach((column, _, i) => {
      if (columnWidthOf(column) !== shares[i]) tr.setNodeAttribute(at, "width", shares[i]);
      at += column.nodeSize;
    });
  }
  // Inner rows first, so the outer ones' positions still hold.
  for (const pos of [...unwrap].sort((a, b) => b - a)) {
    const row = tr.doc.nodeAt(pos);
    if (row?.type !== type) continue;
    if (row.childCount === 1) {
      // Lift the column's blocks out of row and column, the cursor staying in them.
      const end = pos + row.nodeSize;
      tr.step(new ReplaceAroundStep(pos, end, pos + 2, end - 2, Slice.empty, 0, true));
    } else {
      const blocks: Node[] = [];
      row.forEach((column) => {
        column.forEach((block) => {
          blocks.push(block);
        });
      });
      tr.replaceWith(pos, pos + row.nodeSize, blocks);
    }
  }
  return tr.steps.length > steps;
}

/** Whether `from`–`to` in `doc` touches a row or a column. */
function touchesRow(doc: Node, from: number, to: number): boolean {
  let found = false;
  doc.nodesBetween(Math.max(0, from), Math.min(doc.content.size, Math.max(to, from + 1)), (node) => {
    if (found || node.isTextblock) return false;
    if (node.type.name === "column_list" || node.type.name === "column") found = true;
    return !found;
  });
  return found;
}

interface ColumnsState {
  /** Where the block being dragged would drop beside another. */
  drop: ColumnDrop | null;
  /** Shares drawn on a row's columns in place of their own, while a resize moves. */
  preview: ColumnWidthsPreview | null;
  /** Another peer's edit touched a row, which the next edit made here repairs. */
  stale: boolean;
}

/** Shares drawn on the columns of the row at `pos`, in order. */
export interface ColumnWidthsPreview {
  pos: number;
  widths: readonly number[];
}

const setDrop = StateEffect.define<ColumnDrop | null>({ name: "setDrop" });
const setPreview = StateEffect.define<ColumnWidthsPreview | null>({ name: "setPreview" });
/** On the transaction that repaired every row. */
const repaired = StateEffect.define<null>({ name: "repaired" });

export const columnsKey = new PluginKey<ColumnsState>("columns");

/** Where the block being dragged would drop beside another, if anywhere. */
export const columnDrop = (state: EditorState) => columnsKey.getState(state)?.drop ?? null;

/** The shares drawn on a row in place of its own, if any. */
export const columnWidthsPreviewOf = (state: EditorState) => columnsKey.getState(state)?.preview ?? null;

/**
 * Draw `widths` on the columns of the row at `pos`, the selection's by default, without changing the
 * document, as a resize does while it moves; null draws the row's own again. The next change to the
 * document ends it. Asking for what is already drawn dispatches nothing.
 */
export const previewColumnWidths =
  (widths: readonly number[] | null, pos?: number): Command =>
  (state, dispatch) => {
    const row = rowAt(state, pos);
    if (!row || (widths && widths.length !== row.node.childCount)) return false;
    const next = widths && { pos: row.pos, widths };
    if (dispatch && !samePreview(columnWidthsPreviewOf(state), next)) dispatch(skipHistory(StateEffect.add(state.tr, setPreview.of(next))));
    return true;
  };

const samePreview = (a: ColumnWidthsPreview | null, b: ColumnWidthsPreview | null) =>
  a === b || (!!a && !!b && a.pos === b.pos && a.widths.length === b.widths.length && a.widths.every((w, i) => w === b.widths[i]));

/** The block being dragged by its handle, selected whole. */
function draggedBlock(view: EditorView): { from: number; to: number } | null {
  const { selection } = view.state;
  if (!view.dragging?.move || !(selection instanceof NodeSelection) || !selection.node.isBlock) return null;
  return { from: selection.from, to: selection.to };
}

/**
 * Takes drags of this editor's blocks beside another block. It listens on the whole document,
 * since a side drop is often in the margin, where the editor gets no events, and in the capture
 * phase, so the drop it takes doesn't also place a line between blocks.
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
    if (current?.pos !== drop?.pos || current?.side !== drop?.side) this.view.dispatch(skipHistory(StateEffect.add(this.view.state.tr, setDrop.of(drop))));
  }

  private over = (event: DragEvent) => {
    const { view } = this;
    if (view.isDestroyed) return;
    const block = mode.isEditable(view.state) ? draggedBlock(view) : null;
    const drop = block && findColumnDrop(view, event.clientX, event.clientY);
    if (!block || !drop || !placeBeside({ ...block, target: drop.pos, side: drop.side })(view.state)) return this.set(null);
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    this.set(drop);
  };

  private drop = (event: DragEvent) => {
    const { view } = this;
    const drop = columnDrop(view.state);
    const block = drop && draggedBlock(view);
    if (!drop || !block) return this.clear();
    // ProseMirror leaves a prevented drop alone (`handleDOMEvents.drop` below).
    event.preventDefault();
    view.dragging = null;
    this.set(null);
    placeBeside({ ...block, target: drop.pos, side: drop.side })(view.state, view.dispatch);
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
 * Keeps rows whole inside the edit that would break them (`correction`): a row of one column gives
 * way to its blocks, a row in a column is flattened, and widths sum to 1. After another peer's edit
 * or an undo touched a row, the next edit repairs every row.
 */
export const columnsCorrection = correction.of((tr, state) => {
  if (!tr.docChanged) return;
  const stale = columnsKey.getState(state)?.stale;
  repairRows(tr, stale ? null : changedRanges([tr]));
  if (stale) StateEffect.add(tr, repaired.of(null));
});

/**
 * Takes a block dropped beside another, marking where it will go with
 * `data-column-drop="left|right"` on that block. Draws a resize's shares as it moves.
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
          preview = null;
          // A peer corrects only its own edits, but two edits that meet can leave a row to repair, and
          // an undo maps through them: the next edit made here repairs every row.
          if (
            (isRemoteTransaction(tr, state) || isHistoryTransaction(tr, state)) &&
            changedRanges([tr]).some(({ from, to }) => touchesRow(state.doc, from, to))
          )
            stale = true;
        }
        const dropped = StateEffect.valuesOf(tr, setDrop).at(-1);
        if (dropped !== undefined) drop = dropped;
        const previewed = StateEffect.valuesOf(tr, setPreview).at(-1);
        if (previewed !== undefined) preview = previewed;
        if (StateEffect.valuesOf(tr, repaired).length > 0) stale = false;
        return drop === prev.drop && preview === prev.preview && stale === prev.stale ? prev : { drop, preview, stale };
      },
    },
    view: (view) => new DropBeside(view),
    props: {
      handleDOMEvents: { drop: (_view, event) => event.defaultPrevented },
      decorations(state) {
        const decorations: Decoration[] = [];
        const drop = columnDrop(state);
        const node = drop && state.doc.nodeAt(drop.pos);
        if (drop && node)
          decorations.push(
            Decoration.node(drop.pos, drop.pos + node.nodeSize, decorationAttributesOf(state, "column-drop", { "data-column-drop": drop.side })),
          );
        const preview = columnWidthsPreviewOf(state);
        const list = preview && state.doc.nodeAt(preview.pos);
        if (preview && list) {
          // A property of its own, which the column's stored share falls back to when it goes.
          list.forEach((column, offset, i) => {
            const from = preview.pos + 1 + offset;
            decorations.push(Decoration.node(from, from + column.nodeSize, { style: `--editor-column-preview-width: ${preview.widths[i]}` }));
          });
        }
        return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
      },
    },
  });
}
