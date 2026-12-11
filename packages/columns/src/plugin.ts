import { addEffects, changedRanges, defineEffect, effectOf, hasEffect, isRemoteTransaction } from "@editor-components/core";
import { type EditorState, NodeSelection, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { placeBeside } from "./commands";
import { type ColumnDrop, findColumnDrop } from "./drop";
import { repairRows, touchesRow } from "./repair";

interface ColumnsState {
  /** Where the block being dragged would drop beside another. */
  drop: ColumnDrop | null;
  /** Another peer's edit touched a row, which the next edit made here repairs. */
  stale: boolean;
}

const setDrop = defineEffect<ColumnDrop | null>({ set: true });
/** On the transaction that repaired every row. */
const repaired = defineEffect<null>();

export const columnsKey = new PluginKey<ColumnsState>("columns");

/** Where the block being dragged would drop beside another, if anywhere. */
export const columnDrop = (state: EditorState) => columnsKey.getState(state)?.drop ?? null;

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
    if (current?.pos !== drop?.pos || current?.side !== drop?.side) this.view.dispatch(addEffects(this.view.state.tr, setDrop.of(drop)));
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
 * Keeps rows whole, and takes a block dropped beside another, marking where it will go with
 * `data-column-drop="left|right"` on that block.
 */
export function columnsPlugin() {
  return new Plugin<ColumnsState>({
    key: columnsKey,
    state: {
      init: () => ({ drop: null, stale: false }),
      apply(tr, prev, _before, state) {
        let { drop, stale } = prev;
        if (tr.docChanged) {
          drop = null;
          // A peer repairs only its own edits, but two edits that meet can leave a row to repair.
          if (isRemoteTransaction(tr, state) && changedRanges([tr]).some(({ from, to }) => touchesRow(state.doc, from, to))) stale = true;
        }
        const dropped = effectOf(tr, setDrop);
        if (dropped !== undefined) drop = dropped;
        if (hasEffect(tr, repaired)) stale = false;
        return drop === prev.drop && stale === prev.stale ? prev : { drop, stale };
      },
    },
    appendTransaction(transactions, _old, state) {
      // Only the peer that made an edit repairs after it.
      const local = (tr: Transaction) => tr.docChanged && !isRemoteTransaction(tr, state);
      if (!transactions.some(local)) return null;
      const stale = columnsKey.getState(state)?.stale;
      const tr = repairRows(state, stale ? null : changedRanges(transactions, local));
      return tr || stale ? addEffects(tr ?? state.tr, repaired.of(null)) : null;
    },
    view: (view) => new DropBeside(view),
    props: {
      handleDOMEvents: { drop: (_view, event) => event.defaultPrevented },
      decorations(state) {
        const drop = columnDrop(state);
        const node = drop && state.doc.nodeAt(drop.pos);
        return drop && node ? DecorationSet.create(state.doc, [Decoration.node(drop.pos, drop.pos + node.nodeSize, { "data-column-drop": drop.side })]) : null;
      },
    },
  });
}
