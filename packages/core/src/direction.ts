import type { EditorView } from "prosemirror-view";
import { isDOMElement } from "./dom";

// Text direction, as CodeMirror's: read from the DOM (the `dir` attribute or CSS `direction` on the
// editor or anything around it), never configured, so the page's own direction is the editor's.

/** Which way text runs: left to right, or right to left. */
export type Direction = "ltr" | "rtl";

/** The direction `element` lays out in, as CSS computes it. */
export function directionOf(element: Element): Direction {
  const win = element.ownerDocument.defaultView;
  return win?.getComputedStyle(element).direction === "rtl" ? "rtl" : "ltr";
}

/** The editor's base direction, as CodeMirror's `view.textDirection`: its element's CSS `direction`. */
export function textDirection(view: EditorView): Direction {
  return directionOf(view.dom);
}

/**
 * The direction of the line at `pos`, `textDirection.at(view, pos)`, as CodeMirror's `view.textDirectionAt`: a block with a `dir`
 * of its own, in an editor that runs the other way, gives its own.
 */
function textDirectionAt(view: EditorView, pos: number): Direction {
  const { node } = view.domAtPos(pos);
  const element = isDOMElement(node) ? node : node.parentElement;
  return element ? directionOf(element) : textDirection(view);
}

/** An arrow key, by the side it points to. */
export type ArrowDirection = "left" | "right" | "up" | "down";

/**
 * Whether an arrow moves forward in the document at `pos`: down, and right in left-to-right text or
 * left in right-to-left text, as CodeMirror's `cursorCharLeft` moves backward in left-to-right text.
 * Without a view, right is forward.
 */
export function arrowIsForward(view: EditorView | undefined, dir: ArrowDirection, pos: number): boolean {
  if (dir === "up" || dir === "down") return dir === "down";
  return (dir === "right") !== (!!view && textDirectionAt(view, pos) === "rtl");
}

textDirection.at = textDirectionAt;
