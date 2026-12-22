import { createState, type Extension, union } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { color } from "../src/color";
import { doc } from "../src/doc";
import { paragraph } from "../src/paragraph";
import { basicSetup } from "@editor-components/basic";

/** Press a key as ProseMirror names it (`Mod-Shift-h`; Mod is Ctrl here); whether a binding took it. */
function press(view: EditorView, combo: string) {
  const parts = combo.split(/-(?!$)/);
  const key = parts.pop() ?? combo;
  const event = new KeyboardEvent("keydown", {
    key,
    ctrlKey: parts.includes("Mod"),
    shiftKey: parts.includes("Shift"),
    altKey: parts.includes("Alt"),
    cancelable: true,
  });
  return !!view.someProp("handleKeyDown", (f) => f(view, event));
}

let view: EditorView | undefined;
afterEach(() => view?.destroy());
function mount(extension: Extension, html: string, from: number, to = from) {
  const state = createState(extension, { content: html });
  view = new EditorView(document.createElement("div"), { state: state.apply(state.tr.setSelection(TextSelection.create(state.doc, from, to))) });
  return view;
}

test("color.toggleHighlight can be rebound or unbound", () => {
  // color.toggleHighlight moves with bind, and bind([]) takes ⌘⇧H off; the background is still color's
  const moved = mount(union(doc(), paragraph(), color({ highlight: "green" }), color.toggleHighlight.keys(["Mod-Alt-h"])), "<p>hello</p>", 1, 6);
  expect(press(moved, "Mod-Shift-h")).toBe(false);
  expect(press(moved, "Mod-Alt-h")).toBe(true);
  expect(color.backgroundOf(moved.state)).toBe("green");
  moved.destroy();
  const off = mount(union(basicSetup(), color.toggleHighlight.keys([])), "<p>hello</p>", 1, 6);
  expect(press(off, "Mod-Shift-h")).toBe(false);
  expect(color.backgroundOf(off.state)).toBe(null);
});

test("Backspace and Delete variants run the same handlers", () => {
  // Backspace's and Delete's other keys (Mod-, Shift-) run the same handlers as the keys themselves
  const html = "<ul><li><p>a</p></li><li><p>b</p></li></ul><p>c</p>";
  const after = (combo: string, at: number) => {
    const pressed = mount(basicSetup(), html, at);
    expect(press(pressed, combo), combo).toBe(true);
    const doc = pressed.state.doc.toString();
    pressed.destroy();
    return doc;
  };
  // At the start of the second item, and at the end of the paragraph before the list's end.
  const backspace = after("Backspace", 8);
  expect(backspace).toBe('doc(bullet_list(list_item(paragraph("a"))), paragraph("b"), paragraph("c"))');
  for (const combo of ["Mod-Backspace", "Shift-Backspace"]) expect(after(combo, 8), combo).toBe(backspace);
  const del = after("Delete", 9);
  for (const combo of ["Mod-Delete"]) expect(after(combo, 9), combo).toBe(del);
});
