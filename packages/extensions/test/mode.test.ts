import { type EditorMode, mode, modeOf } from "@editor-components/core";
import { collabPeers, setup, tagged, stateOf } from "@editor-components/test-utils";
import { Fragment, Slice } from "prosemirror-model";
import { type EditorState, TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test, vi } from "vitest";
import { checklist } from "../src/checklist";

import { folding } from "../src/folding";
import { pageSetup } from "./setup";

const b = tagged(pageSetup());

/** `state` in `mode`, as the `mode.set` command leaves it. */
function inMode(state: EditorState, to: EditorMode): EditorState {
  let next = state;
  mode.set(to)(state, (tr) => (next = state.apply(tr)));
  return next;
}

let current: ReturnType<typeof setup> | undefined;
afterEach(() => {
  current?.destroy();
  current = undefined;
  vi.restoreAllMocks();
});

const page = (editorMode: EditorMode, content: Parameters<typeof setup>[1]) => (current = setup([pageSetup(), mode({ mode: editorMode })], content));

describe.each(["view", "comment"] as const)("the %s mode", (editorMode) => {
  const CONTENT = "<p>Hello world</p><ul><li><p>One</p></li><li><p>Two</p></li></ul>";

  test("a to-do's box is read-only", () => {
    // a screen reader hears the box can't be ticked here
    const { view } = page(editorMode, '<div data-node="checklist-item"><div data-slot="checklist-text">Ship</div></div>');
    const box = view.dom.querySelector("[data-slot=checklist-box]");
    expect(box?.getAttribute("aria-readonly")).toBe("true");
  });

  test("nothing the person does changes the document", () => {
    // nothing the person does changes the document: typing, paste, drop, Enter, Backspace, Tab
    const { view, doc, type, press, select } = page(editorMode, CONTENT);
    const before = doc();
    select(6);
    type("abc");
    press("Enter");
    press("Backspace");
    press("Delete");
    // Backspace and Delete in text are the browser's own: ProseMirror reads them from the DOM.
    view.dispatch(view.state.tr.delete(5, 6));
    select(19);
    press("Tab");
    press("Shift-Tab");
    // ProseMirror's own paste, bypassing the clipboard event the uneditable text never gets.
    const paste = () => new Event("paste") as ClipboardEvent;
    view.pasteHTML("<p>pasted</p>", paste());
    view.pasteText("pasted", paste());
    // A drop, as ProseMirror dispatches one, and a cut.
    const slice = new Slice(Fragment.from(view.state.schema.text("dropped")), 0, 0);
    view.dispatch(view.state.tr.replaceSelection(slice).setMeta("uiEvent", "drop"));
    select(1, 6);
    view.dispatch(view.state.tr.deleteSelection().setMeta("uiEvent", "cut"));
    expect(doc()).toBe(before);
    // The selection still moves, so text can be selected and copied.
    expect(view.state.selection.from).toBe(1);
    expect(view.state.selection.to).toBe(6);
  });

  test("the text is read-only, with a caret and its keys", () => {
    // the text keeps its caret and every key that leaves the document alone; an editing key falls through to the browser, which types nothing
    const { view } = page(editorMode, CONTENT);
    expect(view.dom.getAttribute("contenteditable")).toBe("true");
    expect(view.dom.getAttribute("aria-readonly")).toBe("true");
    expect(view.dom.getAttribute("data-mode")).toBe(editorMode);
    expect(view.dom.getAttribute("inputmode")).toBe("none");
    // Tab in the second item would indent it: refused, so the browser's Tab moves focus on.
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 24)));
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    view.dom.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
    const typed = new InputEvent("beforeinput", { inputType: "insertText", data: "x", bubbles: true, cancelable: true });
    view.dom.dispatchEvent(typed);
    expect(typed.defaultPrevented).toBe(true);
  });

  test("to-dos don't tick; toggles still fold", () => {
    const { view, doc, select } = page(
      editorMode,
      '<div data-node="checklist-item"><div data-slot="checklist-text">Buy</div></div><ul data-node="toggle-list"><li><p>Summary</p><p>Body</p></li></ul>',
    );
    // jsdom has no layout: ProseMirror asks for the element at the press when no handler takes it.
    document.elementFromPoint ??= () => null;
    const box = view.dom.querySelector("[data-slot=checklist-box]");
    expect(box).not.toBeNull();
    box?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    select(2);
    current!.run(checklist.toggleChecked);
    expect(doc()).not.toContain("checked=true");
    // The toggle is the list's item.
    const toggle = view.state.doc.child(0).nodeSize + 1;
    expect(current!.run(folding.toggleAt(toggle))).toBe(true);
    expect(folding.isFolded(view.state, toggle)).toBe(true);
  });

  test("a click on a link opens it in a new tab", () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const { view } = page(editorMode, '<p>See <a href="https://example.com/">the site</a></p>');
    view.dom.querySelector("a")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    expect(open).toHaveBeenCalledWith("https://example.com/", "_blank", "noopener,noreferrer");
  });

  test("peer edits still arrive and stay in step", () => {
    const { peers, sync } = collabPeers(({ doc, p }) => doc(p("Hello")), {
      ada: [pageSetup(), mode({ mode: "edit" })],
      bo: [pageSetup(), mode({ mode: editorMode })],
    });
    const [ada, bo] = peers as [(typeof peers)[number], (typeof peers)[number]];
    ada.edit((s) => s.tr.insertText(" there", 6));
    bo.edit((s) => s.tr.insertText("!", 6));
    sync();
    expect(bo.state.doc.textContent).toBe("Hello there");
    expect(bo.state.doc.toJSON()).toEqual(ada.state.doc.toJSON());
  });

  test("allowDocChange lets the app's own change through", () => {
    // a change marked allowDocChange gets through: the app's own, such as loading a newer version
    const { view, doc } = page(editorMode, b.doc(b.p("Old")));
    view.dispatch(mode.allowDocChange(view.state.tr.insertText("New ", 1)));
    expect(doc()).toBe('doc(paragraph("New Old"))');
  });
});

describe("the mode", () => {
  test("defaults to edit; mode.set keeps plugin state", () => {
    const state = stateOf([pageSetup(), mode()], ({ doc, p }) => doc(p("Hi")));
    expect(modeOf(state)).toBe("edit");
    const typed = state.apply(state.tr.insertText("!", 3));
    const viewing = inMode(typed, "view");
    expect(modeOf(viewing)).toBe("view");
    expect(viewing.apply(viewing.tr.insertText("?", 1)).doc.textContent).toBe("Hi!");
    const editing = inMode(viewing, "edit");
    expect(editing.apply(editing.tr.insertText("?", 1)).doc.textContent).toBe("?Hi!");
  });

  test("in edit, the text is editable and not read-only", () => {
    const { view, doc, type, select } = page("edit", b.doc(b.p("Hi")));
    select(3);
    type("!");
    expect(doc()).toBe('doc(paragraph("Hi!"))');
    expect(view.editable).toBe(true);
    expect(view.dom.hasAttribute("aria-readonly")).toBe(false);
    mode.set("view")(view.state, view.dispatch);
    expect(view.dom.getAttribute("aria-readonly")).toBe("true");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    expect(view.state.selection.from).toBe(1);
  });

  test("suggest without a recorder changes nothing", () => {
    const { doc, type, select } = page("suggest", b.doc(b.p("Hi")));
    select(3);
    type("!");
    expect(doc()).toBe('doc(paragraph("Hi"))');
  });
});
