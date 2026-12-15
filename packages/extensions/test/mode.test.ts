import { allowDocChange, createState, defineMode, type EditorMode, modeOf, setMode, union } from "@editor-components/core";
import { collabPeers, setup } from "@editor-components/test-utils";
import { Fragment, Slice } from "prosemirror-model";
import { type EditorState, TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test, vi } from "vitest";
import { toggleChecked } from "../src/checklist";
import { isFolded, toggleFoldAt } from "../src/toggle-list";
import { defineBasicExtension } from "@editor-components/basic";

/** `state` in `mode`, as the `setMode` command leaves it. */
function inMode(state: EditorState, mode: EditorMode): EditorState {
  let next = state;
  setMode(mode)(state, (tr) => (next = state.apply(tr)));
  return next;
}

let current: ReturnType<typeof setup> | undefined;
afterEach(() => {
  current?.destroy();
  current = undefined;
  vi.restoreAllMocks();
});

const page = (mode: EditorMode, content: string) => (current = setup(union(defineBasicExtension(), defineMode({ mode })), content));

describe.each(["view", "comment"] as const)("the %s mode", (mode) => {
  const CONTENT = "<p>Hello world</p><ul><li><p>One</p></li><li><p>Two</p></li></ul>";

  test("nothing the person does changes the document: typing, paste, drop, Enter, Backspace, Tab", () => {
    const { view, doc, type, press, select } = page(mode, CONTENT);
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

  test("the text says it's read-only and can't be edited, but takes focus", () => {
    const { view } = page(mode, CONTENT);
    expect(view.editable).toBe(false);
    expect(view.dom.getAttribute("contenteditable")).toBe("false");
    expect(view.dom.getAttribute("aria-readonly")).toBe("true");
    expect(view.dom.getAttribute("data-mode")).toBe(mode);
    expect(view.dom.getAttribute("tabindex")).toBe("0");
  });

  test("a to-do's box doesn't tick; a toggle still folds, as folding is the reader's own", () => {
    const { view, doc, select } = page(
      mode,
      '<div data-node="checklist_item"><div data-slot="checklist-text">Buy</div></div><ul data-node="toggle_list"><li><p>Summary</p><p>Body</p></li></ul>',
    );
    // jsdom has no layout: ProseMirror asks for the element at the press when no handler takes it.
    document.elementFromPoint ??= () => null;
    const box = view.dom.querySelector("[data-slot=checklist-box]");
    expect(box).not.toBeNull();
    box?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    select(2);
    current!.run(toggleChecked);
    expect(doc()).not.toContain("checked=true");
    // The toggle is the list's item.
    const toggle = view.state.doc.child(0).nodeSize + 1;
    expect(current!.run(toggleFoldAt(toggle))).toBe(true);
    expect(isFolded(view.state, toggle)).toBe(true);
  });

  test("a click on a link opens it in a new tab", () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const { view } = page(mode, '<p>See <a href="https://example.com/">the site</a></p>');
    view.dom.querySelector("a")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    expect(open).toHaveBeenCalledWith("https://example.com/", "_blank", "noopener,noreferrer");
  });

  test("another peer's edits still arrive, and the documents stay the same", () => {
    const { peers, sync } = collabPeers("<p>Hello</p>", {
      ada: union(defineBasicExtension(), defineMode({ mode: "edit" })),
      bo: union(defineBasicExtension(), defineMode({ mode })),
    });
    const [ada, bo] = peers as [(typeof peers)[number], (typeof peers)[number]];
    ada.edit((s) => s.tr.insertText(" there", 6));
    bo.edit((s) => s.tr.insertText("!", 6));
    sync();
    expect(bo.state.doc.textContent).toBe("Hello there");
    expect(bo.state.doc.toJSON()).toEqual(ada.state.doc.toJSON());
  });

  test("a change marked allowDocChange gets through: the app's own, such as loading a newer version", () => {
    const { view, doc } = page(mode, "<p>Old</p>");
    view.dispatch(allowDocChange(view.state.tr.insertText("New ", 1)));
    expect(doc()).toBe('doc(paragraph("New Old"))');
  });
});

describe("the mode", () => {
  test("is edit by default, and setMode swaps it while plugins keep their state", () => {
    const state = createState(union(defineBasicExtension(), defineMode()), { content: "<p>Hi</p>" });
    expect(modeOf(state)).toBe("edit");
    const typed = state.apply(state.tr.insertText("!", 3));
    const viewing = inMode(typed, "view");
    expect(modeOf(viewing)).toBe("view");
    expect(viewing.apply(viewing.tr.insertText("?", 1)).doc.textContent).toBe("Hi!");
    const editing = inMode(viewing, "edit");
    expect(editing.apply(editing.tr.insertText("?", 1)).doc.textContent).toBe("?Hi!");
  });

  test("in edit, the text is editable and not read-only", () => {
    const { view, doc, type, select } = page("edit", "<p>Hi</p>");
    select(3);
    type("!");
    expect(doc()).toBe('doc(paragraph("Hi!"))');
    expect(view.editable).toBe(true);
    expect(view.dom.hasAttribute("aria-readonly")).toBe(false);
    setMode("view")(view.state, view.dispatch);
    expect(view.dom.getAttribute("aria-readonly")).toBe("true");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    expect(view.state.selection.from).toBe(1);
  });

  test("suggest without something that records suggestions changes nothing", () => {
    const { doc, type, select } = page("suggest", "<p>Hi</p>");
    select(3);
    type("!");
    expect(doc()).toBe('doc(paragraph("Hi"))');
  });
});
