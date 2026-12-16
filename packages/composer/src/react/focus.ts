import { useFocusChange } from "@editor-components/react";
import { Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";

/** How many frames `autoFocus` tries for: half a second, the time a popover takes to open. */
const FOCUS_FRAMES = 30;

/**
 * The caret at the start or end of the text, and the focus on it as soon as the text can take it:
 * now, or on a later frame while it is still hidden or being placed. Returns the stop.
 */
export function focusWhenShown(view: EditorView, at: "start" | "end"): () => void {
  const win = view.dom.ownerDocument.defaultView;
  let frames = 0;
  let id = 0;
  let live = true;
  const attempt = () => {
    if (!live || view.isDestroyed || view.hasFocus()) return;
    view.focus();
    if (!view.hasFocus() && ++frames < FOCUS_FRAMES && win) id = win.requestAnimationFrame(attempt);
  };
  // From a passive effect, after React's commit, which a dispatch (focusing dispatches too) would
  // flush in the middle of, and before any key: keys typed right after what opened the box (↑ to edit) land in it.
  const { state } = view;
  view.dispatch(state.tr.setSelection(at === "start" ? Selection.atStart(state.doc) : Selection.atEnd(state.doc)));
  attempt();
  return () => {
    live = false;
    if (id) win?.cancelAnimationFrame(id);
  };
}

/** Whether the text has focus: unlike `:focus-within`, not while a button in the box does. */
export function useTextFocus(): boolean {
  const [focused, setFocused] = useState(false);
  useFocusChange(setFocused);
  return focused;
}
