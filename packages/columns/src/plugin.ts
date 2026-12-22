import { type Command, correction, Effect } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedRanges, isUndoRedo, skipHistory } from "@editor-components/core/internal";

import { type EditorState, NodeSelection, Plugin, PluginKey, type PluginView } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { placeBeside, rowAt } from "./commands";
import { type ColumnDrop, findColumnDrop } from "./drop";
import { repairRows, touchesRow } from "./repair";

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

const setDrop = Effect.define<ColumnDrop | null>({ name: "setDrop" });
const setPreview = Effect.define<ColumnWidthsPreview | null>({ name: "setPreview" });
/** On the transaction that repaired every row. */
const repaired = Effect.define<null>({ name: "repaired" });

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
    if (dispatch && !samePreview(columnWidthsPreviewOf(state), next)) dispatch(skipHistory(Effect.add(state.tr, setPreview.of(next))));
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
    if (current?.pos !== drop?.pos || current?.side !== drop?.side) this.view.dispatch(skipHistory(Effect.add(this.view.state.tr, setDrop.of(drop))));
  }

  private over = (event: DragEvent) => {
    const { view } = this;
    if (view.isDestroyed) return;
    const block = view.editable ? draggedBlock(view) : null;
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
  if (stale) Effect.add(tr, repaired.of(null));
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
          if ((isRemoteTransaction(tr, state) || isUndoRedo(tr, state)) && changedRanges([tr]).some(({ from, to }) => touchesRow(state.doc, from, to)))
            stale = true;
        }
        const dropped = Effect.valuesOf(tr, setDrop).at(-1);
        if (dropped !== undefined) drop = dropped;
        const previewed = Effect.valuesOf(tr, setPreview).at(-1);
        if (previewed !== undefined) preview = previewed;
        if (Effect.valuesOf(tr, repaired).length > 0) stale = false;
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
        if (drop && node) decorations.push(Decoration.node(drop.pos, drop.pos + node.nodeSize, { "data-column-drop": drop.side }));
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
