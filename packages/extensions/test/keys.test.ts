import { createState, type Extension, union, deleteBackward } from "@editor-components/core";
import { TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, describe } from "vitest";
import { color } from "../src/color";
import { doc } from "../src/doc";
import { paragraph } from "../src/paragraph";
import { pageSetup } from "./setup";
import { setup, tagged } from "@editor-components/test-utils";
import { folding } from "../src/folding";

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
  const off = mount(union(pageSetup(), color.toggleHighlight.keys([])), "<p>hello</p>", 1, 6);
  expect(press(off, "Mod-Shift-h")).toBe(false);
  expect(color.backgroundOf(off.state)).toBe(null);
});

test("Backspace and Delete variants run the same handlers", () => {
  // Backspace's and Delete's other keys (Mod-, Shift-) run the same handlers as the keys themselves
  const html = "<ul><li><p>a</p></li><li><p>b</p></li></ul><p>c</p>";
  const after = (combo: string, at: number) => {
    const pressed = mount(pageSetup(), html, at);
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

describe("Backspace joining code", () => {
  // Backspace at the start of a code block joins its text to the line before. ProseMirror's own join
  // (`joinMaybeClear`, through `clearIncompatible`) turns the code's "\n"s into the schema's
  // `linebreakReplacement` (hard_break), as a code block after a plain paragraph shows. The joins
  // beside a folded toggle and after a list do the same.

  test("after a folded toggle, code lines become hard breaks", () => {
    // after a folded toggle, the summary gets the code's lines as hard breaks, no raw newline
    const extension = pageSetup();
    const { doc, p, li, pre, toggle_list } = tagged<"toggle_list">(extension);
    const ed = setup(extension, doc(toggle_list(li(p("A"), p("body"))), pre("x\ny")));
    expect(ed.run(folding.toggleAt(1))).toBe(true);
    ed.select(ed.view.state.doc.child(0).nodeSize + 1);
    ed.run(deleteBackward);
    expect(ed.view.state.doc.firstChild?.firstChild?.firstChild?.textContent).not.toContain("\n");
    ed.destroy();
  });

  test.each(["nested", "flat"] as const)("%s: after an open list, code lines become hard breaks", (lists) => {
    // %s: after an open list, the last line gets the code's lines as hard breaks, no raw newline
    const extension = lists === "flat" ? pageSetup({ lists: "flat" }) : pageSetup();
    const { doc, p, ul, li, pre, list } = tagged<"list">(extension);
    const ed = setup(extension, doc(lists === "flat" ? list(p("body")) : ul(li(p("body"))), pre("x\ny")));
    ed.select(ed.view.state.doc.child(0).nodeSize + 1);
    ed.run(deleteBackward);
    expect(ed.view.state.doc.textContent).not.toContain("\n");
    expect(ed.doc()).toContain('paragraph("bodyx", hard_break, "y")');
    ed.destroy();
  });
});
