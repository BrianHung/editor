import { addEffects, defineEffect, scrollerOf } from "@editor-components/core";
import { PluginKey, Selection, type SelectionBookmark } from "prosemirror-state";
import type { Node as ProseMirrorNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { BlockSelection, isBlockSelection } from "./selection";

/* Selecting blocks with the pointer: a box dragged from the margin, and Shift-click. */

/** The plugin's state: while a margin drag runs, the selection from before it, kept mapped. */
export const key = new PluginKey<SelectionBookmark | null>("block-selection");
/** Remember the selection from before a marquee drag (a bookmark), or forget it (null). */
export const setBefore = defineEffect<SelectionBookmark | null>();

/** The start of the top-level block a position is in or beside, or null in an empty document. */
function topLevelAt(doc: ProseMirrorNode, pos: number): number | null {
  const $pos = doc.resolve(pos);
  if ($pos.depth > 0) return $pos.before(1);
  if ($pos.nodeAfter) return pos;
  return $pos.nodeBefore ? pos - $pos.nodeBefore.nodeSize : null;
}

/**
 * The start of the top-level block nearest a point's height, for a press beside the text: found as
 * prosemirror-view finds a position from a point (`posAtCoords`), across the middle of the editor,
 * so it reads the layout of the block there, not of every block.
 */
function nearestBlock(view: EditorView, y: number): number | null {
  const rect = view.dom.getBoundingClientRect();
  // An editor that isn't laid out (hidden, or in a DOM without layout) has no block at any height.
  if (rect.height <= 0 || rect.width <= 0) return null;
  const top = Math.min(Math.max(y, rect.top + 1), rect.bottom - 1);
  const found = view.posAtCoords({ left: rect.left + rect.width / 2, top });
  return found ? topLevelAt(view.state.doc, found.inside >= 0 ? found.inside : found.pos) : null;
}

/** A top-level block's box on screen. */
const boxOf = (view: EditorView, pos: number) => {
  const dom = view.nodeDOM(pos);
  return dom instanceof HTMLElement ? dom.getBoundingClientRect() : null;
};

/**
 * The first and last top-level blocks a box crosses, from the blocks at its top and bottom edges:
 * one stepped past when the edge is in the gap after it (or before it), so only the blocks at the
 * edges are measured.
 */
function blocksInBox(view: EditorView, box: { left: number; right: number; top: number; bottom: number }): [number, number] | null {
  const rect = view.dom.getBoundingClientRect();
  if (box.bottom < rect.top || box.top > rect.bottom || box.right < rect.left || box.left > rect.right) return null;
  const { doc } = view.state;
  let first = nearestBlock(view, box.top);
  let last = nearestBlock(view, box.bottom);
  if (first === null || last === null) return null;
  const firstBox = boxOf(view, first);
  if (firstBox && firstBox.bottom <= box.top) {
    const next = first + (doc.nodeAt(first)?.nodeSize ?? 0);
    first = next < doc.content.size ? next : first;
  }
  const lastBox = boxOf(view, last);
  if (lastBox && lastBox.top >= box.bottom) {
    const before = doc.resolve(last).nodeBefore;
    last = before ? last - before.nodeSize : last;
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
  const win = doc.defaultView ?? window;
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
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return false;
    // The text's own padding, or the page around it: an element that holds the editor. A control, a
    // menu or the block handle beside the text doesn't hold it, so a press there never starts a box.
    if (target !== view.dom && !target.contains(view.dom)) return false;
    const rect = view.dom.getBoundingClientRect();
    return e.clientX >= rect.left - margin && e.clientX <= rect.right + margin && e.clientY >= rect.top && e.clientY <= rect.bottom;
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
    // A box that only spans the margin's width still selects the blocks beside it.
    const rect = view.dom.getBoundingClientRect();
    const crossed = blocksInBox(view, { ...box, left: Math.min(box.left, rect.right - 1), right: Math.max(box.right, rect.left + 1) });
    // Crossing none, the selection from before the drag, mapped through any edit since (a collaborator's).
    const next = crossed ? BlockSelection.create(view.state.doc, crossed[0], crossed[1]) : key.getState(view.state)?.resolve(view.state.doc);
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
      const pos = handled ? null : nearestBlock(view, e.clientY);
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
    scroll = scrollerOf(view.dom, true);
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
  event.preventDefault();
  view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, selection.anchorBlock, head)));
  return true;
}
