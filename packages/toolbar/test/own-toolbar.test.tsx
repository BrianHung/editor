import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { bold } from "@editor-components/extensions/bold";
import { italic } from "@editor-components/extensions/italic";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { bubbleMenu } from "../src";
import { useBubbleMenu, useCommandState, useToolbar } from "../src/react";

afterEach(cleanup);
// jsdom draws nothing: a command that scrolls the selection into view measures it.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

const extension = union(basicSetup(), bubbleMenu());
const items = [bold.item, italic.item];

let view: EditorView;
const renders: Record<string, number> = {};

function ItemButton({ item }: { item: (typeof items)[number] }) {
  const { buttonProps } = useCommandState(item);
  renders[item.name] = (renders[item.name] ?? 0) + 1;
  return (
    <button {...buttonProps} aria-label={item.label}>
      {item.label}
    </button>
  );
}

/** A selection toolbar from the hooks alone: no parts, plain buttons. */
function SelectionToolbar() {
  view = useEditorView() as EditorView;
  const menu = useBubbleMenu();
  const { rootProps } = useToolbar();
  if (!menu.open) return null;
  return (
    <div {...menu.popupProps}>
      <div {...rootProps} role="toolbar" aria-label="Formatting">
        {items.map((item) => (
          <ItemButton key={item.name} item={item} />
        ))}
      </div>
    </div>
  );
}

test("a selection toolbar from the hooks alone", async () => {
  // a toolbar of plain buttons, from useBubbleMenu, useToolbar and useCommandState: it shows on a selection, toggles bold, keeps focus in the text, arrows between its buttons, and Escape goes back to the text
  render(
    <Editor.Root extension={extension} defaultContent="<p>hello world</p>">
      <Editor.Content />
      <SelectionToolbar />
    </Editor.Root>,
  );
  await act(async () => {
    view.dom.focus();
    fireEvent.pointerDown(view.dom);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  expect(screen.queryByRole("toolbar")).toBe(null);
  await act(async () => {
    fireEvent.pointerUp(document);
    await new Promise((resolve) => setTimeout(resolve));
  });
  const toolbar = screen.getByRole("toolbar", { name: "Formatting" });
  expect(toolbar.getAttribute("data-orientation")).toBe("horizontal");

  const boldButton = screen.getByRole("button", { name: "Bold" });
  const italicButton = screen.getByRole("button", { name: "Italic" });
  expect(boldButton.getAttribute("aria-pressed")).toBe("false");
  expect(boldButton.getAttribute("aria-keyshortcuts")).toMatch(/\+B$/);
  const italics = renders.italic;
  await act(async () => {
    fireEvent.mouseDown(boldButton);
    fireEvent.click(boldButton);
  });
  expect(view.state.doc.firstChild?.firstChild?.marks.map((m) => m.type.name)).toEqual(["strong"]);
  expect(boldButton.getAttribute("aria-pressed")).toBe("true");
  expect(boldButton.hasAttribute("data-active")).toBe(true);
  expect(document.activeElement).toBe(view.dom);
  // Only the button whose state flipped drew again.
  expect(renders.italic).toBe(italics);

  // Alt+F10 goes in; the arrows, Home and End move along it.
  await act(async () => void bubbleMenu.focus(view.state, view.dispatch));
  expect(document.activeElement).toBe(boldButton);
  fireEvent.keyDown(boldButton, { key: "ArrowRight" });
  expect(document.activeElement).toBe(italicButton);
  fireEvent.keyDown(italicButton, { key: "ArrowRight" });
  expect(document.activeElement).toBe(boldButton);
  fireEvent.keyDown(boldButton, { key: "End" });
  expect(document.activeElement).toBe(italicButton);
  fireEvent.keyDown(italicButton, { key: "Home" });
  expect(document.activeElement).toBe(boldButton);

  // Escape goes back to the text, with the toolbar still over it; put away, it is gone until the selection changes.
  await act(async () => void fireEvent.keyDown(boldButton, { key: "Escape" }));
  expect(document.activeElement).toBe(view.dom);
  expect(screen.queryByRole("toolbar")).not.toBe(null);
  await act(async () => void bubbleMenu.close(view.state, view.dispatch));
  expect(screen.queryByRole("toolbar")).toBe(null);
});
