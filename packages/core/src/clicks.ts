import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/**
 * A press the browser counts as the first of its clicks (`detail` 1) is a single click to
 * prosemirror-view too. The view counts clicks itself, by time and distance only (500ms and a few
 * pixels from the last press in the editor), so a press soon after a double click on the same word
 * counts as its third even when the browser has started a new count because a click outside the
 * editor came between, on a toolbar's button, say. Since prosemirror-view 1.43, which selects as the
 * button goes down, that press selects the whole paragraph, and the second press of a double click
 * that follows lands inside that selection and only puts the cursor down.
 */
export const clickCount = new Plugin({
  props: {
    handleDOMEvents: {
      mousedown(view, event) {
        if (event.detail === 1) lastClick(view).time = 0;
        return false;
      },
    },
  },
});

/**
 * The view's record of the last press, which it counts double and triple clicks from. prosemirror-view
 * has no public way to start the count again, so this reaches its internal `input.lastClick` (listed
 * in DESIGN.md as one of the internals we depend on); this is the only place that does.
 */
function lastClick(view: EditorView): { time: number } {
  return (view as unknown as { input: { lastClick: { time: number } } }).input.lastClick;
}
