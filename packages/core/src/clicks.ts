import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** The plugin that makes a press the browser counts as a first click one to prosemirror-view too. */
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

/** The view's record of the last press, from its internal `input.lastClick`. Reported upstream: pending. */
function lastClick(view: EditorView): { time: number } {
  return (view as unknown as { input: { lastClick: { time: number } } }).input.lastClick;
}
