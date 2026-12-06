import type { EditorView } from "prosemirror-view";

/**
 * What a popover is positioned against: the shape Base UI's `anchor` and Floating UI's virtual
 * references take. Every hook gives its `anchor` as one of these, or null while there is nothing to
 * anchor to: a new object when what it stands for changes, so a positioner re-anchors, and measured
 * each time it is asked, so it follows edits and scrolling.
 */
export interface VirtualAnchor {
  getBoundingClientRect: () => DOMRect;
  /** The element whose scrolling and resizing move it, so the popover follows. */
  contextElement?: Element;
}

/**
 * An element as an anchor, looked up each time it is measured: one a node view draws after the hook
 * runs, or redraws, is still found. `contextElement` is the element (else `fallback`, the editor's), so a
 * positioner follows it as it resizes.
 */
export function elementAnchor(find: () => Element | null | undefined, fallback?: Element): VirtualAnchor {
  return {
    getBoundingClientRect: () => find()?.getBoundingClientRect() ?? new DOMRect(),
    get contextElement() {
      return find() ?? fallback;
    },
  };
}

/** A range of the document; a position is a range whose `from` and `to` are the same. */
type DocRange = { from: number; to: number };

/** The screen box of a document range, or null where the view has no layout (tests, hidden). */
export function rectOf(view: EditorView, { from, to }: DocRange): DOMRect | null {
  // A popover may measure its anchor after the editor has gone.
  if (view.isDestroyed) return null;
  try {
    const a = view.coordsAtPos(from);
    const b = to === from ? a : view.coordsAtPos(to, -1);
    const left = Math.min(a.left, b.left);
    const top = Math.min(a.top, b.top);
    return new DOMRect(left, top, Math.max(a.right, b.right) - left, Math.max(a.bottom, b.bottom) - top);
  } catch {
    return null;
  }
}

/** A range of the document as an anchor, measured each time it is asked. */
export function rangeAnchor(view: EditorView, range: DocRange): VirtualAnchor {
  const { from, to } = range;
  return { getBoundingClientRect: () => rectOf(view, { from, to }) ?? new DOMRect(), contextElement: view.dom };
}

/**
 * What is being typed after a trigger (`/`, `@`), as an anchor: the box of the element a style draws
 * as its chip (`selector`, `[data-autocomplete-query]`), so a menu lines up with the chip's edge, or the
 * caret's box at `pos` before the chip is drawn.
 */
export function chipAnchor(view: EditorView, pos: number, selector: string): VirtualAnchor {
  return {
    getBoundingClientRect: () => {
      const chip = view.isDestroyed ? null : view.dom.querySelector(selector);
      return chip?.getBoundingClientRect() ?? rectOf(view, { from: pos, to: pos }) ?? new DOMRect();
    },
    contextElement: view.dom,
  };
}

/**
 * The cursor at `pos` as an anchor, as tall as its text block: a menu under it clears the whole
 * line, padding included, rather than only the letters.
 */
export function lineAnchor(view: EditorView, pos: number): VirtualAnchor {
  return {
    getBoundingClientRect: () => {
      const caret = rectOf(view, { from: pos, to: pos }) ?? new DOMRect();
      if (view.isDestroyed) return caret;
      const $pos = view.state.doc.resolve(Math.min(pos, view.state.doc.content.size));
      const dom = $pos.depth > 0 ? view.nodeDOM($pos.before()) : null;
      if (!(dom instanceof Element)) return caret;
      const line = dom.getBoundingClientRect();
      return new DOMRect(caret.left, line.top, caret.width, line.height);
    },
    contextElement: view.dom,
  };
}
