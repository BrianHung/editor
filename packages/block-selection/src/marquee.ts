import { addEffects, isDOMElement } from "@editor-components/core";
import { scrollerOf } from "@editor-components/extensions/scroller";
import { Selection, TextSelection } from "prosemirror-state";
import type { Node as ProseMirrorNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { BlockSelection, isBlockSelection } from "./selection";
import { withoutFixed } from "./commands";
import { key, setBefore } from "./state";

/* Selecting blocks with the pointer: a box dragged from the margin, Shift-click, and a drag or Shift-click across blocks. */

/** The start of the top-level block a position is in or beside, or null in an empty document. */
function topLevelAt(doc: ProseMirrorNode, pos: number): number | null {
  const $pos = doc.resolve(pos);
  if ($pos.depth > 0) return $pos.before(1);
  if ($pos.nodeAfter) return pos;
  return $pos.nodeBefore ? pos - $pos.nodeBefore.nodeSize : null;
}

type Box = { left: number; right: number; top: number; bottom: number };

/**
 * The editor's text: its box inside its border and padding, where its blocks are. A padded editor
 * (a page with room around its text) has blocks only there, so heights and the middle are measured
 * on it, not on the editor's own box.
 */
function textBox(view: EditorView): Box {
  const rect = view.dom.getBoundingClientRect();
  const style = view.dom.ownerDocument.defaultView?.getComputedStyle(view.dom);
  const px = (value: string | undefined) => Number.parseFloat(value ?? "") || 0;
  return {
    left: rect.left + px(style?.borderLeftWidth) + px(style?.paddingLeft),
    right: rect.right - px(style?.borderRightWidth) - px(style?.paddingRight),
    top: rect.top + px(style?.borderTopWidth) + px(style?.paddingTop),
    bottom: rect.bottom - px(style?.borderBottomWidth) - px(style?.paddingBottom),
  };
}

/**
 * The start of the top-level block nearest a point's height, for a press beside the text: found as
 * prosemirror-view finds a position from a point (`posAtCoords`), across the middle of the text,
 * so it reads the layout of the block there, not of every block.
 */
function nearestBlock(view: EditorView, text: Box, y: number): number | null {
  // An editor that isn't laid out (hidden, or in a DOM without layout) has no block at any height.
  if (text.bottom <= text.top || text.right <= text.left) return null;
  const top = Math.min(Math.max(y, text.top + 1), text.bottom - 1);
  const found = view.posAtCoords({ left: (text.left + text.right) / 2, top });
  return found ? topLevelAt(view.state.doc, found.inside >= 0 ? found.inside : found.pos) : null;
}

/** A top-level block's box on screen. */
const boxOf = (view: EditorView, pos: number) => {
  const dom = view.nodeDOM(pos);
  return isDOMElement(dom) ? dom.getBoundingClientRect() : null;
};

/**
 * The first and last top-level blocks a box crosses, from the blocks nearest its top and bottom
 * edges: stepped past when the edge is in the gap after it (or before it), so only the blocks at
 * the edges are measured. A box in a gap, or in the padding above or below every block, crosses none.
 */
function blocksInBox(view: EditorView, text: Box, box: Box): [number, number] | null {
  if (box.bottom < text.top || box.top > text.bottom || box.right < text.left || box.left > text.right) return null;
  const { doc } = view.state;
  let first = nearestBlock(view, text, box.top);
  let last = nearestBlock(view, text, box.bottom);
  if (first === null || last === null) return null;
  const firstBox = boxOf(view, first);
  if (firstBox && firstBox.bottom <= box.top) {
    first += doc.nodeAt(first)?.nodeSize ?? 0;
    if (first >= doc.content.size) return null;
  }
  const lastBox = boxOf(view, last);
  if (lastBox && lastBox.top >= box.bottom) {
    const before = doc.resolve(last).nodeBefore;
    if (!before) return null;
    last -= before.nodeSize;
  }
  return first <= last ? [first, last] : null;
}

/** How near the top or bottom of the visible page a box's corner starts scrolling it, in px, and its fastest step per frame. */
const EDGE = 40;
const SPEED = 20;

/**
 * Drag a box from the margin to select the blocks it crosses; a click there puts the cursor in the
 * nearest block. Held near the top or bottom of the visible page, the box scrolls it, faster the
 * nearer the edge, and keeps its start where it was on the page.
 */
export function marquee(view: EditorView, margin: number) {
  const doc = view.dom.ownerDocument;
  const win = doc.defaultView;
  // A document with no window has no pointer to drag.
  if (!win) return null;
  // Where the press was, in the scroller's content: client coordinates plus its scroll when pressed.
  let start: { x: number; y: number } | null = null;
  let pointer = { x: 0, y: 0 };
  let band: HTMLElement | null = null;
  let scroll: HTMLElement | null = null;
  let frame = 0;

  const scrollTop = () => (scroll ? scroll.scrollTop : win.scrollY);
  const scrollLeft = () => (scroll ? scroll.scrollLeft : win.scrollX);
  /** The visible part of the scroller, in client coordinates. */
  const viewport = () => {
    const rect = scroll?.getBoundingClientRect();
    return { top: Math.max(rect?.top ?? 0, 0), bottom: Math.min(rect?.bottom ?? win.innerHeight, win.innerHeight) };
  };

  const startsBox = (e: MouseEvent) => {
    if (e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey || !view.editable) return false;
    const target = isDOMElement(e.target) ? e.target : null;
    if (!target) return false;
    // The text's own padding, or the page around it: an element that holds the editor. A control, a
    // menu or the block handle beside the text doesn't hold it, so a press there never starts a box.
    if (target !== view.dom && !target.contains(view.dom)) return false;
    // In the editor's own box (its padding included), or `margin` beside its text.
    const rect = view.dom.getBoundingClientRect();
    const text = textBox(view);
    return (
      e.clientX >= Math.min(rect.left, text.left - margin) &&
      e.clientX <= Math.max(rect.right, text.right + margin) &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom
    );
  };

  /** Draw the box from the press to the pointer, and select the blocks it crosses. */
  const update = () => {
    if (!start || !band || view.isDestroyed) return;
    const x = start.x - scrollLeft();
    const y = start.y - scrollTop();
    const box = {
      left: Math.min(x, pointer.x),
      right: Math.max(x, pointer.x),
      top: Math.min(y, pointer.y),
      bottom: Math.max(y, pointer.y),
    };
    Object.assign(band.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` });
    // A box that only spans the margin, or the editor's padding, still selects the blocks beside it.
    const text = textBox(view);
    const crossed = blocksInBox(view, text, { ...box, left: Math.min(box.left, text.right - 1), right: Math.max(box.right, text.left + 1) });
    // Crossing none, the selection from before the drag, mapped through any edit since (a collaborator's).
    const next = (crossed && withoutFixed(BlockSelection.create(view.state.doc, crossed[0], crossed[1]))) || key.getState(view.state)?.resolve(view.state.doc);
    if (next && !next.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(next));
  };

  /** Each frame the pointer is held near an edge: scroll toward it, and grow the box with the page. */
  const tick = () => {
    frame = 0;
    if (!start || !band || view.isDestroyed) return;
    const { top, bottom } = viewport();
    const step =
      pointer.y < top + EDGE
        ? -Math.ceil(((top + EDGE - pointer.y) / EDGE) * SPEED)
        : pointer.y > bottom - EDGE
          ? Math.ceil(((pointer.y - bottom + EDGE) / EDGE) * SPEED)
          : 0;
    if (!step) return;
    const was = scrollTop();
    if (scroll) scroll.scrollTop += Math.max(-SPEED, Math.min(SPEED, step));
    else win.scrollBy(0, Math.max(-SPEED, Math.min(SPEED, step)));
    if (scrollTop() === was) return;
    update();
    frame = win.requestAnimationFrame(tick);
  };

  const move = (e: MouseEvent) => {
    if (!start || view.isDestroyed) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!band) {
      if (Math.hypot(e.clientX - (start.x - scrollLeft()), e.clientY - (start.y - scrollTop())) < 4) return;
      band = doc.createElement("div");
      band.setAttribute("data-slot", "block-selection-band");
      band.style.cssText =
        "position:fixed;pointer-events:none;z-index:40;background:var(--editor-block-selection-band,rgb(35 131 226 / 0.1));border-radius:var(--editor-block-selection-band-radius,0)";
      (view.dom.parentElement ?? doc.body).append(band);
      view.dispatch(addEffects(view.state.tr, setBefore.of(view.state.selection.getBookmark())));
    }
    update();
    if (!frame) frame = win.requestAnimationFrame(tick);
  };

  /** End the drag; `forget` the selection from before it, unless the editor is going. */
  const stop = (forget = true) => {
    doc.removeEventListener("mousemove", move);
    doc.removeEventListener("mouseup", up);
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    if (band && forget && !view.isDestroyed) view.dispatch(addEffects(view.state.tr, setBefore.of(null)));
    band?.remove();
    band = null;
    start = null;
  };

  const up = (e: MouseEvent) => {
    if (!start || view.isDestroyed) return stop();
    if (!band) {
      // A click: the editor's own click handlers first (a click below the last block starts one
      // there), as ProseMirror would have run them; otherwise the cursor goes to the end of the
      // nearest block, as a click past a line's end does.
      const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
      const handled = !!at && !!view.someProp("handleClick", (f) => f(view, at.pos, e));
      const pos = handled ? null : nearestBlock(view, textBox(view), e.clientY);
      if (pos !== null) {
        const end = pos + (view.state.doc.nodeAt(pos)?.nodeSize ?? 0);
        view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(end), -1)));
      }
    }
    stop();
    view.focus();
  };

  const down = (e: MouseEvent) => {
    if (!startsBox(e)) return;
    e.preventDefault();
    scroll = scrollerOf(view.dom, { overflowing: true });
    start = { x: e.clientX + scrollLeft(), y: e.clientY + scrollTop() };
    pointer = { x: e.clientX, y: e.clientY };
    doc.addEventListener("mousemove", move);
    doc.addEventListener("mouseup", up);
  };

  doc.addEventListener("mousedown", down, true);
  return {
    destroy() {
      doc.removeEventListener("mousedown", down, true);
      stop(false);
    },
  };
}

/** Shift-click on a block while blocks are selected selects up to it. */
export function shiftClick(view: EditorView, event: MouseEvent): boolean {
  const { selection } = view.state;
  if (!event.shiftKey || !isBlockSelection(selection)) return false;
  const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
  if (!hit) return false;
  const depth = selection.$from.depth;
  const $pos = view.state.doc.resolve(hit.inside >= 0 ? hit.inside : hit.pos);
  // The block at the selection's level the click is in, or the nearest one when it's beside them.
  let head: number;
  if ($pos.depth > depth && $pos.start(depth) === selection.$from.start(depth)) head = $pos.before(depth + 1);
  else if ($pos.depth === depth && $pos.start(depth) === selection.$from.start(depth) && $pos.nodeAfter) head = $pos.pos;
  else return false;
  const blocks = withoutFixed(BlockSelection.create(view.state.doc, selection.anchorBlock, head));
  if (!blocks) return false;
  event.preventDefault();
  view.dispatch(view.state.tr.setSelection(blocks));
  return true;
}

/**
 * A press that leaves text selected across blocks, by a drag or a Shift-click, selects the blocks
 * instead, as Notion does: whole blocks are what a pointer crossing them means.
 */
export function selectAcrossBlocks(view: EditorView, event: MouseEvent) {
  if (event.button !== 0 || !view.editable) return;
  const doc = view.dom.ownerDocument;
  const up = () => {
    doc.removeEventListener("mouseup", up);
    // After ProseMirror has read the selection the press made.
    setTimeout(() => {
      if (view.isDestroyed) return;
      const { selection } = view.state;
      if (!(selection instanceof TextSelection) || selection.$from.sameParent(selection.$to)) return;
      const between = BlockSelection.between(selection.$anchor, selection.$head);
      const blocks = between && withoutFixed(between);
      if (blocks) view.dispatch(view.state.tr.setSelection(blocks));
    });
  };
  doc.addEventListener("mouseup", up);
}
