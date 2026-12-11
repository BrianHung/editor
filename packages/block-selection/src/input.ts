import { Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isBlockSelection } from "./selection";

/**
 * Text to type into, for input the keys don't see: an IME composition, or a change Android's
 * keyboard makes to the DOM itself. Either would rewrite the hidden text under the selected blocks
 * (prosemirror-view reads a change across blocks as a plain replace, without `handleTextInput`). So
 * the selection becomes a cursor first: with `typingReplaces`, in an empty block in place of the
 * selected ones; else at the end of the last, where the text goes after them.
 */
export function cursorForInput(view: EditorView, replace: boolean) {
  const { state } = view;
  const { selection } = state;
  if (!isBlockSelection(selection)) return;
  const tr = state.tr;
  const type = selection.$from.parent.contentMatchAt(selection.$from.index()).defaultType;
  if (replace && type?.isTextblock) {
    tr.replaceWith(selection.from, selection.to, type.create());
    tr.setSelection(TextSelection.create(tr.doc, selection.from + 1));
  } else tr.setSelection(Selection.near(selection.$to, -1));
  view.dispatch(tr.scrollIntoView());
}
