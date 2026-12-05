import { type Editor, type Extension, createEditor } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";

/** A mounted editor and a person at its keyboard. */
export function setup<E extends Extension>(extension: E, content?: string) {
  const editor = createEditor({ extension, defaultContent: content });
  const place = document.createElement("div");
  document.body.append(place);
  const view = editor.mount(place);
  const doc = () => editor.state.doc.toString();

  /** Type text through the editor's input handlers, so input rules fire. */
  const type = (text: string) => {
    for (const ch of text) {
      const { from, to } = view.state.selection;
      const handled = view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)));
      if (!handled) view.dispatch(view.state.tr.insertText(ch, from, to));
    }
  };

  /** Press a key like "Enter", "Mod-b" or "Shift-Tab"; Mod is Ctrl here (jsdom isn't a Mac). Returns whether a handler took it. */
  const press = (combo: string) => {
    const parts = combo.split("-");
    const key = parts.pop()!;
    const has = (m: string) => parts.includes(m);
    const event = new KeyboardEvent("keydown", {
      key,
      ctrlKey: has("Mod") || has("Ctrl"),
      shiftKey: has("Shift"),
      altKey: has("Alt"),
      bubbles: true,
      cancelable: true,
    });
    return !!view.someProp("handleKeyDown", (f) => f(view, event));
  };

  /** Put the cursor (or a selection) at document positions. */
  const select = (from: number, to = from) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));

  const destroy = () => {
    editor.unmount();
    place.remove();
  };
  return { editor: editor as Editor<NonNullable<E["_typing"]>>, view, doc, type, press, select, destroy };
}
