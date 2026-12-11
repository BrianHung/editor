import { type Extension, createState, dispatchTransaction } from "@editor-components/core";
import { type Command, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { stateOf, type Tagged } from "./builders";

/** A plain ProseMirror view of the extension, and a person at its keyboard. `content` is HTML, or a tagged document (`tagged`), selected as its tags say. */
export function setup(extension: Extension, content?: string | Tagged) {
  const place = document.createElement("div");
  document.body.append(place);
  const view: EditorView = new EditorView(place, {
    state: typeof content === "object" ? stateOf(extension, content) : createState(extension, { content }),
    // As Editor.Root dispatches: through the extensions' dispatch filters, recorded for the listeners.
    dispatchTransaction,
  });
  const doc = () => view.state.doc.toString();
  /** Run a command on the view, as a button would. */
  const run = (command: Command) => command(view.state, view.dispatch, view);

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
    // "Mod--" is Mod and "-": the key is what follows the last modifier.
    const key = parts.pop() || "-";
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
    view.destroy();
    place.remove();
  };
  return { view, doc, run, type, press, select, destroy };
}

export { type CollabPeersOptions, collabPeers, type Peer } from "./peers";
export { type Builder, selectionOf, stateOf, type Tagged, tagged } from "./builders";
export { commandsIn, dryRunsThatApply } from "./dry-runs";
