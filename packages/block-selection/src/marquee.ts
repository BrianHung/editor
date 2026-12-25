import { StateEffect, mode, type MeasureRequest, requestMeasure, isDOMElement, isDOMNode, scrollerOf } from "@editor-components/core";
import { Selection, TextSelection } from "prosemirror-state";
import type { Node as ProseMirrorNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { BlockSelection, isBlockSelection, key, setBefore } from "./selection";
import { withoutFixed } from "./commands";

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

/** The box a drag draws, beside the editor; it keeps the selection from before it, which it goes back to while it crosses no block. */
function drawBand(view: EditorView): HTMLElement {
  const doc = view.dom.ownerDocument;
  const band = doc.createElement("div");
  band.setAttribute("data-slot", "block-selection-band");
  // Its tint is the app's stylesheet's; where it is, is the drag's.
  band.style.cssText = "position:fixed;pointer-events:none;z-index:40";
  (view.dom.parentElement ?? doc.body).append(band);
  view.dispatch(StateEffect.add(view.state.tr, setBefore.of(view.state.selection.getBookmark())));
  return band;
}

/** Take the box away; `forget` the selection from before it, unless the editor is going. */
function removeBand(view: EditorView, band: HTMLElement, forget: boolean) {
  if (forget && !view.isDestroyed) view.dispatch(StateEffect.add(view.state.tr, setBefore.of(null)));
  band.remove();
}

const placeBand = (band: HTMLElement, box: Box) =>
  Object.assign(band.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` });

/** What a box scrolls: the element that scrolls the editor, or the window. */
function pageScroller(win: Window, scroll: HTMLElement | null) {
  const top = () => (scroll ? scroll.scrollTop : win.scrollY);
  return {
    top,
    left: () => (scroll ? scroll.scrollLeft : win.scrollX),
    /** Scroll down by `step` (up, negative). */
    by: (step: number) => {
      if (scroll) scroll.scrollTop += step;
      else win.scrollBy(0, step);
    },
    /** Its visible part, in client coordinates. */
    viewport: () => {
      const rect = scroll?.getBoundingClientRect();
      return { top: Math.max(rect?.top ?? 0, 0), bottom: Math.min(rect?.bottom ?? win.innerHeight, win.innerHeight) };
    },
  };
}

/** Whether a press starts a box: a plain left press on the editor's padding or the page around it, near its text. */
function startsBox(view: EditorView, e: MouseEvent, margin: number): boolean {
  if (e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey || !mode.isEditable(view.state)) return false;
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
}

/** The selection a box makes: the blocks it crosses, or with none the selection from before the drag. A layout read. */
function selectionInBox(view: EditorView, box: Box): Selection | null {
  // A box that only spans the margin, or the editor's padding, still selects the blocks beside it.
  const text = textBox(view);
  const crossed = blocksInBox(view, text, { ...box, left: Math.min(box.left, text.right - 1), right: Math.max(box.right, text.left + 1) });
  // Crossing none, the selection from before the drag, mapped through any edit since (a collaborator's).
  return (crossed && withoutFixed(BlockSelection.create(view.state.doc, crossed[0], crossed[1]))) || key.getState(view.state)?.resolve(view.state.doc) || null;
}

/** How far to scroll this frame for a pointer at `y`: toward an edge it is near, faster the nearer, at most `SPEED`. */
function edgeStep(y: number, { top, bottom }: { top: number; bottom: number }): number {
  const step = y < top + EDGE ? -Math.ceil(((top + EDGE - y) / EDGE) * SPEED) : y > bottom - EDGE ? Math.ceil(((y - bottom + EDGE) / EDGE) * SPEED) : 0;
  return Math.max(-SPEED, Math.min(SPEED, step));
}

/**
 * A click beside the text: on the editor's own padding, its click handlers first (a click below the
 * last block starts one there), as ProseMirror would have run them; otherwise the cursor goes to the
 * end of the nearest block, as a click past a line's end does. A press on the page around the editor
 * isn't a click in the document, whose handlers may read its target: ProseMirror never gives them
 * one from outside, and neither does this.
 */
function clickBeside(view: EditorView, e: MouseEvent) {
  const at = isDOMNode(e.target) && view.dom.contains(e.target) ? view.posAtCoords({ left: e.clientX, top: e.clientY }) : null;
  if (at && view.someProp("handleClick", (f) => f(view, at.pos, e))) return;
  const pos = nearestBlock(view, textBox(view), e.clientY);
  if (pos === null) return;
  const end = pos + (view.state.doc.nodeAt(pos)?.nodeSize ?? 0);
  view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(end), -1)));
}

/** Where a box drag is: its press in the scroller's content, the pointer, the band drawn, and what scrolls. */
interface BoxDrag {
  start: { x: number; y: number } | null;
  band: HTMLElement | null;
  pointer: { x: number; y: number };
  scroller: ReturnType<typeof pageScroller>;
}

/** How a box drag reads the layout, draws, and scrolls toward an edge the pointer is held near. */
function boxDrawing(view: EditorView, drag: () => BoxDrag) {
  // The scroller's offset the last frame scrolled from: a frame that finds it there again has hit the end.
  let scrolledFrom: number | null = null;

  /** The box from the press to the pointer, and the selection it makes. A layout read. */
  const measure = () => {
    const { start, band, pointer, scroller } = drag();
    if (!start || !band || view.isDestroyed) return null;
    const x = start.x - scroller.left();
    const y = start.y - scroller.top();
    const box = { left: Math.min(x, pointer.x), right: Math.max(x, pointer.x), top: Math.min(y, pointer.y), bottom: Math.max(y, pointer.y) };
    return { box, selection: selectionInBox(view, box) };
  };

  /** Draw the box, and select what it crosses. */
  const draw = (measured: ReturnType<typeof measure>) => {
    const { band } = drag();
    if (!measured || !band) return;
    placeBand(band, measured.box);
    const { selection } = measured;
    if (selection && !selection.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(selection));
  };

  /**
   * Each frame the pointer is held near an edge, in the view's measure: read how far to scroll and
   * what the box crosses, then draw it and scroll toward the edge, faster the nearer. It stops once
   * the pointer leaves the edge or the scroller can't move.
   */
  const frame: MeasureRequest<{ step: number; top: number; measured: ReturnType<typeof measure> } | null> = {
    key: boxDrawing,
    read: () => {
      const measured = measure();
      if (!measured) return null;
      const { pointer, scroller } = drag();
      const top = scroller.top();
      return { step: top === scrolledFrom ? 0 : edgeStep(pointer.y, scroller.viewport()), top, measured };
    },
    write: (next) => {
      if (!next) return;
      draw(next.measured);
      if (!next.step) return;
      scrolledFrom = next.top;
      drag().scroller.by(next.step);
      requestMeasure(view, frame);
    },
  };

  const edgeScroll = () => {
    scrolledFrom = null;
    requestMeasure(view, frame);
  };
  return { measure, draw, edgeScroll };
}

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
  let scroller = pageScroller(win, null);

  const { draw, measure, edgeScroll } = boxDrawing(view, () => ({ start, band, pointer, scroller }));

  const move = (e: MouseEvent) => {
    if (!start || view.isDestroyed) return;
    pointer = { x: e.clientX, y: e.clientY };
    if (!band) {
      if (Math.hypot(e.clientX - (start.x - scroller.left()), e.clientY - (start.y - scroller.top())) < 4) return;
      band = drawBand(view);
    }
    draw(measure());
    edgeScroll();
  };

  /** End the drag; `forget` the selection from before it, unless the editor is going. */
  const stop = (forget = true) => {
    doc.removeEventListener("mousemove", move);
    doc.removeEventListener("mouseup", up);
    if (band) removeBand(view, band, forget);
    band = null;
    start = null;
  };

  const up = (e: MouseEvent) => {
    if (!start || view.isDestroyed) return stop();
    if (!band) clickBeside(view, e);
    stop();
    view.focus();
  };

  const down = (e: MouseEvent) => {
    if (!startsBox(view, e, margin)) return;
    e.preventDefault();
    scroller = pageScroller(win, scrollerOf(view.dom, { overflowing: true }));
    start = { x: e.clientX + scroller.left(), y: e.clientY + scroller.top() };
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
 * instead: whole blocks are what a pointer crossing them means.
 */
export function selectAcrossBlocks(view: EditorView, event: MouseEvent) {
  if (event.button !== 0 || !mode.isEditable(view.state)) return;
  const doc = view.dom.ownerDocument;
  const up = () => {
    doc.removeEventListener("mouseup", up);
    // In the view's next measure, after ProseMirror has read the selection the press made.
    requestMeasure(view, {
      read: (view) => {
        const { selection } = view.state;
        if (!(selection instanceof TextSelection) || selection.$from.sameParent(selection.$to)) return null;
        const between = BlockSelection.between(selection.$anchor, selection.$head);
        return between && withoutFixed(between);
      },
      write: (blocks, view) => blocks && view.dispatch(view.state.tr.setSelection(blocks)),
    });
  };
  doc.addEventListener("mouseup", up);
}
