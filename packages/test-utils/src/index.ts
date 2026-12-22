import { type Command, createState, type Extension } from "@editor-components/core";
import { dispatchTransaction } from "@editor-components/core/binding";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { type Builders, stateOf, type Tagged, tagged } from "./builders";

/**
 * A plain ProseMirror view of the extension, and a person at its keyboard. `content` is HTML, a
 * tagged document (`tagged`), or one built from the extension's own builders
 * (`({ doc, p }) => doc(p("one<a>"))`), selected as its tags say.
 */
export function setup(extension: Extension, content?: string | Tagged | ((nodes: Builders) => Tagged)) {
  const place = document.createElement("div");
  document.body.append(place);
  const built = typeof content === "function" ? content(tagged(extension)) : content;
  const view: EditorView = new EditorView(place, {
    state: typeof built === "object" ? stateOf(extension, built) : createState(extension, { content: built }),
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
export { apply, type Builder, type Builders, selectionOf, stateOf, type Tagged, tagged } from "./builders";
