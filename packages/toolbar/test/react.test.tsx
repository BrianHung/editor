import { docOf } from "@editor-components/test-utils";
import { type Command, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AllSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { createPortal } from "react-dom";
import { bubbleMenu } from "../src";
import { Toolbar, useBubbleMenu } from "../src/react";

afterEach(cleanup);
// jsdom draws nothing: reading the selection scrolls to it, which measures it.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

const extension = union(basicSetup(), bubbleMenu());

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** A bubble menu with no popover: shown while open, its anchor the selection, with a menu in a portal of its own. */
function Bubble() {
  const { open, anchor, popupProps, partProps } = useBubbleMenu({ show: (s) => !s.selection.empty });
  return open ? (
    <div {...popupProps} data-anchored={anchor ? "" : undefined}>
      bubble <button type="button">Bubble bold</button>
      {createPortal(
        <div {...partProps}>
          <button type="button">Menu item</button>
        </div>,
        document.body,
      )}
    </div>
  ) : null;
}

function App({ content = "<p></p>" }: { content?: string }) {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Probe />
      <Editor.Content />
      <Toolbar.Root aria-label="Formatting">
        <Toolbar.Group aria-label="Text">
          <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
          <Toolbar.Block node="heading" attrs={{ level: 1 }}>
            H1
          </Toolbar.Block>
        </Toolbar.Group>
        <Toolbar.Separator />
        <input aria-label="URL" />
      </Toolbar.Root>
      <Bubble />
    </Editor.Root>
  );
}

test("toolbar buttons show state, run commands, and arrow", async () => {
  render(<App content="<p>hello</p>" />);
  await act(async () => {});
  const bold = screen.getByRole("button", { name: "Bold" });
  const h1 = screen.getByRole("button", { name: "H1" });
  expect(screen.getByRole("toolbar").getAttribute("aria-orientation")).toBe("horizontal");
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  expect(bold.getAttribute("aria-pressed")).toBe("false");
  await act(async () => {
    fireEvent.click(bold);
  });
  expect(bold.getAttribute("aria-pressed")).toBe("true");
  expect(bold.hasAttribute("data-active")).toBe(true);
  await act(async () => {
    fireEvent.click(h1);
  });
  expect(view.state.doc.toString()).toBe('doc(heading(strong("hello")))');
  expect(h1.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("group", { name: "Text" })).toBeTruthy();
  // The arrows move between buttons, across groups; a field keeps its own.
  bold.focus();
  await act(async () => void fireEvent.keyDown(bold, { key: "ArrowRight" }));
  expect(document.activeElement).toBe(h1);
  await act(async () => void fireEvent.keyDown(h1, { key: "ArrowLeft" }));
  expect(document.activeElement).toBe(bold);
  const url = screen.getByRole("textbox", { name: "URL" });
  url.focus();
  fireEvent.keyDown(url, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(url);
});

const bubble = () => document.querySelector("[data-slot=bubble-menu]");

test("the bubble menu's showing, focus and keys", async () => {
  // the bubble menu shows over a selection once the pointer is up, while the text, the menu or its parts have focus; Alt+F10, which the editable names, goes in and Escape out
  render(<App content="<p>hello</p>" />);
  await act(async () => {});
  // A press that becomes a drag of the text ends in pointercancel, never pointerup.
  await act(async () => {
    view.dom.focus();
    fireEvent.pointerDown(view.dom);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  expect(bubble()).toBe(null);
  await act(async () => void fireEvent.pointerCancel(document));
  expect(bubble()!.hasAttribute("data-anchored")).toBe(true);
  expect(view.dom.getAttribute("aria-keyshortcuts")).toBe("Alt+F10");
  // Alt+F10 moves into it from the text; focus in a part in its own portal keeps it; Escape goes back.
  await act(async () => {
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F10", altKey: true })));
  });
  const inside = screen.getByRole("button", { name: "Bubble bold" });
  expect(document.activeElement).toBe(inside);
  await act(async () => {
    screen.getByRole("button", { name: "Menu item" }).focus();
    await new Promise((resolve) => setTimeout(resolve));
  });
  expect(bubble()).not.toBe(null);
  await act(async () => {
    fireEvent.keyDown(inside, { key: "Escape" });
  });
  expect(document.activeElement).toBe(view.dom);
  expect(view.state.selection.from).toBe(1);
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  });
  expect(bubble()).toBe(null);
  expect(view.dom.hasAttribute("aria-keyshortcuts")).toBe(false);
});

test("bubbleMenu.close hides it until the selection changes", async () => {
  // bubbleMenu.close puts the menu away for the selection as it is, until the selection changes
  render(<App content="<p>hello</p>" />);
  await act(async () => {});
  await act(async () => {
    view.dom.focus();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  expect(bubble()).not.toBe(null);
  await act(async () => void bubbleMenu.close(view.state, view.dispatch));
  expect(bubble()).toBe(null);
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 3))));
  expect(bubble()).not.toBe(null);
});

let undoable = false;
/** How often `select` was asked, and run with a dispatch. */
const calls = { asked: 0, dispatched: 0 };
const select: Command = (state, dispatch) => {
  calls.asked++;
  if (dispatch) {
    calls.dispatched++;
    dispatch(state.tr.setSelection(new AllSelection(state.doc)));
  }
  return true;
};
function Flippable({ editable = true }: { editable?: boolean }) {
  return (
    <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hi")))} mode={editable ? "edit" : "view"}>
      <Probe />
      <Editor.Content />
      <Toolbar.Root aria-label="Edit">
        <Toolbar.Button command={() => undoable}>Undo</Toolbar.Button>
        <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
        <Toolbar.Button command={select} keepsDocument>
          Select all
        </Toolbar.Button>
      </Toolbar.Root>
    </Editor.Root>
  );
}

test("inapplicable buttons are aria-disabled but reachable", async () => {
  // a button whose command doesn't apply, or in an editor that can't be edited, is aria-disabled, still reachable, and does nothing
  undoable = false;
  const { rerender } = render(<Flippable />);
  await act(async () => {});
  const undo = screen.getByRole("button", { name: "Undo" });
  expect(undo.getAttribute("aria-disabled")).toBe("true");
  undo.focus();
  await act(async () => void fireEvent.keyDown(undo, { key: "ArrowRight" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Bold" }));
  undoable = true;
  await act(async () => {
    view.dispatch(view.state.tr.insertText("!", 3));
  });
  expect(undo.hasAttribute("aria-disabled")).toBe(false);
  await act(async () => void rerender(<Flippable editable={false} />));
  expect(screen.getByRole("button", { name: "Bold" }).getAttribute("aria-disabled")).toBe("true");
  // A command that leaves the document alone applies where it can't be edited, and checking it only asks.
  const selectAll = screen.getByRole("button", { name: "Select all" });
  expect(selectAll.hasAttribute("aria-disabled")).toBe(false);
  expect(calls.asked).toBeGreaterThan(0);
  expect(calls.dispatched).toBe(0);
  await act(async () => void fireEvent.click(selectAll));
  expect(calls.dispatched).toBe(1);
  expect(view.state.selection instanceof AllSelection).toBe(true);
});

/** Put the editor's view in `views`. */
function Grab({ views }: { views: EditorView[] }) {
  const mounted = useEditorView();
  if (mounted && !views.includes(mounted)) views.push(mounted);
  return null;
}

/** A bubble menu that stays mounted while closed, its one button named `name`. */
function Mounted({ name }: { name: string }) {
  const { open, popupProps } = useBubbleMenu({ show: (s) => !s.selection.empty });
  return (
    <div {...popupProps} hidden={!open}>
      <button type="button">{name}</button>
    </div>
  );
}

function Named({ name, views }: { name: string; views: EditorView[] }) {
  return (
    <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hello")))}>
      <Grab views={views} />
      <Editor.Content />
      <Mounted name={name} />
    </Editor.Root>
  );
}

test("two editors focus their own bubble menu", async () => {
  const views: EditorView[] = [];
  render(
    <>
      <Named name="A's" views={views} />
      <Named name="B's" views={views} />
    </>,
  );
  await act(async () => {});
  for (const v of views) {
    await act(async () => {
      v.focus();
      v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1, 6)));
    });
    await act(async () => void bubbleMenu.focus(v.state, v.dispatch));
    expect(document.activeElement?.textContent).toBe(v === views[0] ? "A's" : "B's");
  }
});
