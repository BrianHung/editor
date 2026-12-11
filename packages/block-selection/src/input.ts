import { Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { deleteBlockSelection } from "./commands";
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

/**
 * Input the keys don't see, over selected blocks, before the view handles it: `compositionstart` and
 * `beforeinput`, listened for on the text in the capture phase. A view's own plugins
 * (react-prosemirror's, which handles every `beforeinput` itself and deletes the selection when a
 * composition starts) hear an event before the state's, so a handler in this plugin's props would
 * come too late. Returns the removal.
 *
 * - A composition starting: the cursor goes where the text can go (`cursorForInput`). Safari starts a
 *   composition before its keydown, so this is the only warning there.
 * - Android types and deletes through `beforeinput`, its keydown (229 for every key) telling nothing:
 *   a deletion deletes the blocks; a key typed does nothing, or with `typingReplaces` replaces them.
 */
export function guardInput(view: EditorView, typingReplaces: boolean): () => void {
  const compositionstart = () => cursorForInput(view, typingReplaces);
  const beforeinput = (event: InputEvent) => {
    if (!isBlockSelection(view.state.selection) || event.isComposing) return;
    const { inputType } = event;
    if (inputType.startsWith("delete") && inputType !== "deleteByCut" && inputType !== "deleteByDrag") {
      event.preventDefault();
      event.stopImmediatePropagation();
      deleteBlockSelection(view.state, view.dispatch);
    } else if (inputType.startsWith("insert")) {
      if (typingReplaces) return cursorForInput(view, true);
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  view.dom.addEventListener("compositionstart", compositionstart, true);
  view.dom.addEventListener("beforeinput", beforeinput, true);
  return () => {
    view.dom.removeEventListener("compositionstart", compositionstart, true);
    view.dom.removeEventListener("beforeinput", beforeinput, true);
  };
}
