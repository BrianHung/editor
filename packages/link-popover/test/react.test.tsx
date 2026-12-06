import { defineBasicExtension } from "@editor-components/extensions";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { LinkPopover, useLinkPopover } from "../src/react";

afterEach(cleanup);

const extension = defineBasicExtension();

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** The parts with no Base UI popover: shown while open. */
function Popover() {
  const link = useLinkPopover();
  if (!link.open) return null;
  return (
    <LinkPopover.Provider value={link}>
      <div {...link.popupProps}>
        {link.mode === "edit" ? (
          <LinkPopover.Input />
        ) : (
          <>
            <LinkPopover.Open />
            <LinkPopover.Edit />
            <LinkPopover.Remove />
          </>
        )}
      </div>
    </LinkPopover.Provider>
  );
}

const keyDown = (key: string, mod = false) =>
  act(async () => {
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key, ctrlKey: mod, metaKey: false })));
  });

test("the cursor in a link shows it; Tab moves focus in; ⌘K edits; Enter normalizes and refuses script links; Escape gives focus back", async () => {
  render(
    <Editor.Root extension={extension} defaultContent={'<p>read the <a href="https://a.com">guide</a> now</p>'}>
      <Probe />
      <Editor.Content />
      <Popover />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => {
    view.dom.focus();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 12)));
  });
  const open = screen.getByRole("link", { name: "https://a.com" });
  expect(open.getAttribute("target")).toBe("_blank");
  expect(open.getAttribute("rel")).toContain("noopener");
  // Focus stays in the text until Tab.
  expect(document.activeElement).toBe(view.dom);
  await keyDown("Tab");
  expect(document.activeElement).toBe(open);

  await act(async () => view.focus());
  await keyDown("k", true);
  const input = screen.getByRole("textbox", { name: "Link" }) as HTMLInputElement;
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe("https://a.com");

  fireEvent.change(input, { target: { value: "javascript:alert(1)" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.getAttribute("aria-invalid")).toBe("true");

  fireEvent.change(input, { target: { value: "example.org" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(view.dom.querySelector("a")?.getAttribute("href")).toBe("https://example.org");
  expect(document.activeElement).toBe(view.dom);
  expect(screen.queryByRole("textbox", { name: "Link" })).toBe(null);

  // Escape closes the editor and gives the text its focus back, changing nothing.
  await keyDown("k", true);
  const again = screen.getByRole("textbox", { name: "Link" });
  fireEvent.change(again, { target: { value: "other.com" } });
  fireEvent.keyDown(again, { key: "Escape" });
  expect(screen.queryByRole("textbox", { name: "Link" })).toBe(null);
  expect(view.dom.querySelector("a")?.getAttribute("href")).toBe("https://example.org");
  expect(document.activeElement).toBe(view.dom);
});

test("a script link from stored JSON shows no link to open", async () => {
  const doc = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "click", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }],
  };
  render(
    <Editor.Root extension={extension} defaultContent={doc}>
      <Probe />
      <Editor.Content />
      <Popover />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => {
    view.dom.focus();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  });
  expect(screen.getByRole("button", { name: "Edit link" })).toBeTruthy();
  expect(screen.queryByRole("link")).toBe(null);
});

let closer: ReturnType<typeof useLinkPopover>;
function Closable() {
  closer = useLinkPopover();
  return closer.open ? <div {...closer.popupProps}>popover</div> : null;
}

test("a closed popover stays closed through edits that move its link, and opens again in another link", async () => {
  render(
    <Editor.Root extension={extension} defaultContent={'<p>read the <a href="https://a.com">guide</a> and <a href="https://b.com">this</a></p>'}>
      <Probe />
      <Editor.Content />
      <Closable />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => {
    view.dom.focus();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 12)));
  });
  expect(screen.queryByText("popover")).not.toBe(null);
  await act(async () => closer.close());
  expect(screen.queryByText("popover")).toBe(null);
  // A collaborator types before the link, and the cursor types in it.
  await act(async () => void view.dispatch(view.state.tr.insertText("x", 1).setMeta("addToHistory", false)));
  await act(async () => void view.dispatch(view.state.tr.insertText("u")));
  expect(screen.queryByText("popover")).toBe(null);
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 3))));
  expect(screen.queryByText("popover")).not.toBe(null);
});
