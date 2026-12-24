import { attributesOf, plugin, setAttributes, ViewPlugin, type Extension } from "@editor-components/core";
import { Fragment, type Node, Slice } from "prosemirror-model";
import { createDropIndicatorPlugin, type Line } from "prosemirror-drop-indicator";
import { dropCursor } from "prosemirror-dropcursor";
import { type EditorState, NodeSelection, Plugin, type PluginView, type Selection } from "prosemirror-state";
import { StepMap } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";

/** What `slice` holds `depth` levels down its open sides: its blocks at its open depth. */
function contentAt(slice: Slice, depth: number): Fragment {
  let content = slice.content;
  for (let d = 0; d < depth; d++) content = content.firstChild?.content ?? Fragment.empty;
  return content;
}

/** Whether `slice` holds whole blocks, as a drag of the block handle or of a selected node does, rather than text. */
const wholeBlocks = (slice: Slice) => slice.openStart === slice.openEnd && contentAt(slice, slice.openStart).firstChild?.isBlock === true;

/** Whether what `slice` holds at its open depth goes in right at `pos`. */
function fitsAt(doc: Node, pos: number, slice: Slice): boolean {
  const $pos = doc.resolve(pos);
  return $pos.parent.canReplace($pos.index(), $pos.index(), contentAt(slice, slice.openStart));
}

/**
 * What whole blocks, `slice`, open through the parents they were dragged out of, put right at `pos`
 * in `doc`: `slice` itself where the blocks fit there as they are (an item between items), or else
 * `slice` closed through as few of those parents as fit there whole (a numbered item above a
 * bulleted list stays numbered, as its own list). Null where none fits, or `slice` isn't whole
 * blocks. The drop line and the drop both read it.
 */
export function blockDrop(doc: Node, pos: number, slice: Slice): Slice | null {
  if (!wholeBlocks(slice)) return null;
  for (let open = slice.openStart; open >= 0; open--) {
    const wrapper = open < slice.openStart ? contentAt(slice, open).firstChild : null;
    // A parent cut down to the blocks may lack what it needs (an item's first paragraph); one that
    // isolates its content (a cell, a column) stays where it is.
    if (wrapper && (wrapper.type.spec.isolating || !wrapper.type.validContent(wrapper.content))) break;
    const candidate = open === slice.openStart ? slice : new Slice(slice.content, open, open);
    if (fitsAt(doc, pos, candidate)) return candidate;
  }
  return null;
}

/** What a drag of `view`'s own content moves: the node ProseMirror dragged by itself, or the selection. */
function draggedOf(view: EditorView): Selection {
  const { dragging } = view;
  return dragging && "node" in dragging && dragging.node instanceof NodeSelection ? dragging.node : view.state.selection;
}

/** What the blocks dragged in `view` put at `pos`, or null: never inside themselves. */
function dropAt(view: EditorView, pos: number): Slice | null {
  const { dragging } = view;
  if (!dragging) return null;
  const { from, to } = draggedOf(view);
  if (dragging.move && pos > from && pos < to) return null;
  return blockDrop(view.state.doc, pos, dragging.slice);
}

/**
 * Drop the blocks dragged in `view`, `dragged`, at `pos` as `slice`, from `dropAt`: in, then, for a
 * move, out of where they were, as one change, with the selection they were dragged with on where
 * they land.
 */
function dropBlocks(view: EditorView, pos: number, dragged: Slice, slice: Slice, move: boolean) {
  const selection = draggedOf(view);
  const tr = view.state.tr.insert(pos, contentAt(slice, slice.openStart));
  // Closed through some of their parents, the blocks are that much deeper.
  let start = pos + dragged.openStart - slice.openStart;
  if (move) {
    const steps = tr.steps.length;
    selection.map(tr.doc, tr.mapping).replace(tr);
    start = tr.mapping.slice(steps).map(start);
  }
  tr.setSelection(selection.map(tr.doc, StepMap.offset(start - selection.from)));
  view.focus();
  view.dispatch(tr.setMeta("uiEvent", "drop"));
}

/** Put `line` (in window coordinates) where `element` draws it, inside `parent`. */
function place(element: HTMLElement, parent: Element, { p1, p2 }: Line) {
  const box = parent.getBoundingClientRect();
  element.style.left = `${p1.x - box.left - parent.clientLeft + parent.scrollLeft}px`;
  element.style.top = `${p1.y - box.top - parent.clientTop + parent.scrollTop}px`;
  element.style.width = `${p2.x - p1.x}px`;
}

/**
 * An editor's own prosemirror-drop-indicator, which keeps the view it last saw in its closure, the
 * line it shows, and where that line is, which is where the blocks drop.
 */
class DropIndicator implements PluginView {
  private readonly shown: PluginView | undefined;
  private line: HTMLElement | null = null;
  private target: { pos: number; doc: Node } | null = null;

  constructor(view: EditorView) {
    const plugin = createDropIndicatorPlugin({
      onDrag: ({ view, pos }) => dropAt(view, pos) != null,
      onShow: ({ view, pos, line }) => this.show(view, pos, line),
      onHide: () => this.hide(),
    });
    this.shown = plugin.spec.view?.(view);
  }

  update(view: EditorView, prev: EditorState) {
    this.shown?.update?.(view, prev);
  }

  destroy() {
    this.shown?.destroy?.();
    this.hide();
  }

  /** Drop the dragged blocks where the line is. False with no line, as for text and files, or a line drawn on another document. */
  drop(view: EditorView, move: boolean): boolean {
    const { target } = this;
    const dragged = view.dragging?.slice;
    const slice = target && dragged && target.doc === view.state.doc ? dropAt(view, target.pos) : null;
    if (!target || !dragged || !slice) return false;
    dropBlocks(view, target.pos, dragged, slice, move);
    return true;
  }

  private show(view: EditorView, pos: number, at: Line) {
    this.target = { pos, doc: view.state.doc };
    const parent = view.dom.offsetParent ?? view.dom.ownerDocument.body;
    if (this.line?.parentNode !== parent) {
      this.line?.remove();
      this.line = parent.appendChild(view.dom.ownerDocument.createElement("div"));
      this.line.setAttribute("data-slot", "editor-drop-indicator");
      this.line.style.pointerEvents = "none";
      setAttributes(this.line, attributesOf(view.state, "editor-drop-indicator", view.state.doc));
    }
    place(this.line, parent, at);
  }

  private hide() {
    this.target = null;
    this.line?.remove();
    this.line = null;
  }
}

const indicators = ViewPlugin.define((view) => new DropIndicator(view), { name: "indicators" });

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Where a drag will drop: a line between blocks for whole blocks, from prosemirror-drop-indicator,
 * where `blockDrop` puts them, and ProseMirror's drop cursor for text and files.
 */
export function dropIndicator(): Extension {
  return (made ??= plugin.of([
    new Plugin({
      view: indicators.view,
      props: {
        // From the blocks as dragged, which the line was decided for, not the `slice` given here,
        // which `transformPasted` has reshaped as for a paste.
        handleDrop: (view, _event, _slice, moved) => indicators.get(view)?.drop(view, moved) ?? false,
      },
    }),
    // A class, the one hook prosemirror-dropcursor gives its element: no data-slot can be put on it.
    dropCursor({ color: false, width: 2, class: "editor-drop-cursor" }),
  ]));
}
