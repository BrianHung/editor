import type { EditorView } from "prosemirror-view";

/**
 * Describe the view's element by its document's description again, which prosemirror-view finds a
 * position by (`posAtCoords`, a click's start), where something took it off: react-prosemirror
 * makes a view on an element whose document is drawn by making ProseMirror's own description and
 * then destroying it, which takes the element's with it while the React one goes on drawing.
 */
export function redescribeDoc(view: EditorView): void {
  const described: unknown = Reflect.get(view, "docView");
  if (described && Reflect.get(view.dom, "pmViewDesc") !== described) Reflect.set(view.dom, "pmViewDesc", described);
}
