import { StateEffect, nodeSpecs, union } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { setup, docOf } from "@editor-components/test-utils";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { linkPopover } from "../src";
import { previewTargetOf } from "../src/popover";
import { LinkPopover, type UseLinkPreview, useLinkPopover, useLinkPreview } from "../src/react";
import { remoteEffect } from "@editor-components/core/binding";

// jsdom measures no text; ProseMirror asks when it scrolls the selection into view.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const extension = union(basicSetup(), linkPopover());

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
    <LinkPopover.Root value={link}>
      <div {...link.popupProps}>
        {link.mode === "edit" ? (
          <LinkPopover.Input />
        ) : (
          <>
            <LinkPopover.Open />
            <LinkPopover.Edit />
          </>
        )}
      </div>
      <button type="button" onClick={() => link.close()}>
        close
      </button>
    </LinkPopover.Root>
  );
}

const keyDown = (key: string, mod = false) =>
  act(async () => {
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key, ctrlKey: mod, metaKey: false })));
  });

const cursor = (pos: number) => act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos))));

function mount(content: string | Record<string, unknown>, editorExtension = extension) {
  render(
    <Editor.Root extension={editorExtension} defaultContent={content}>
      <Probe />
      <Editor.Content />
      <Popover />
    </Editor.Root>,
  );
  return act(async () => view.dom.focus());
}

test("the link popover's focus, editing and Escape", async () => {
  // the cursor in a link shows it; Tab moves focus in; ⌘K edits; Enter normalizes and refuses script links; Escape gives focus back
  await mount('<p>read the <a href="https://a.com">guide</a> now</p>');
  await cursor(12);
  const open = screen.getByRole("link", { name: "https://a.com" });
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
  expect(linkPopover.isEditorOpen(view.state)).toBe(false);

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
  await mount({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "click", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }],
  });
  await cursor(3);
  expect(screen.getByRole("button", { name: "Edit link" })).toBeTruthy();
  expect(screen.queryByRole("link")).toBe(null);
});

test("⌘K edits selections or links; local edits close it", () => {
  // ⌘K edits a selection or a link, not a bare cursor; another peer's edit keeps it open, an edit or a click here closes it
  const { view, press, select } = setup(extension, ({ a, doc, p }) => doc(p("read the ", a({ href: "https://a.com" }, "guide"), " now")));
  select(3);
  expect(press("Mod-k")).toBe(false);
  select(1, 5);
  expect(press("Mod-k")).toBe(true);
  view.dispatch(StateEffect.add(view.state.tr.insertText("x", 1), remoteEffect.of(true)));
  expect(linkPopover.isEditorOpen(view.state)).toBe(true);
  view.dispatch(view.state.tr.insertText("y", 1));
  expect(linkPopover.isEditorOpen(view.state)).toBe(false);
  press("Mod-k");
  select(14);
  expect(linkPopover.isEditorOpen(view.state)).toBe(false);
});

test("the popover yields to a toolbar holding the field", async () => {
  // the popover steps aside while a toolbar holds the link's field, but not for a link the cursor rests in
  await mount('<p>read the <a href="https://a.com">guide</a> now</p>', union(extension, linkPopover.editorHost.of("toolbar")));
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5))));
  await act(async () => void linkPopover.openEditor(view.state, view.dispatch));
  expect(linkPopover.isEditorOpen(view.state)).toBe(true);
  expect(document.querySelector('[data-slot="link-popover"]')).toBeNull();
  await cursor(12);
  await keyDown("k", true);
  expect(document.querySelector('[data-slot="link-popover"]')).not.toBeNull();
});

test("a closed popover stays closed until another link", async () => {
  // a closed popover stays closed through edits that move its link, and opens again in another link
  await mount('<p>read the <a href="https://a.com">guide</a> and <a href="https://b.com">this</a></p>');
  await cursor(12);
  const shown = () => screen.queryByRole("link", { name: /^https:/ });
  expect(shown()).not.toBe(null);
  await act(async () => screen.getByText("close").click());
  expect(shown()).toBe(null);
  // Another peer types before the link, and the cursor types in it.
  await act(async () => void view.dispatch(StateEffect.add(view.state.tr.insertText("x", 1), remoteEffect.of(true))));
  await act(async () => void view.dispatch(view.state.tr.insertText("u")));
  expect(shown()).toBe(null);
  await cursor(view.state.doc.content.size - 3);
  expect(screen.getByRole("link", { name: "https://b.com" })).toBeTruthy();
});

/** A mention as `@editor-components/mentions` stores one, drawn with a label inside. */
const mention = nodeSpecs.of({
  mention: {
    group: "inline",
    inline: true,
    atom: true,
    attrs: { id: {}, kind: { default: "person" }, label: { default: "" }, url: { default: null } },
    toDOM: (node) => ["span", { "data-node": "mention", "data-id": node.attrs.id }, ["span", { "data-slot": "mention-label" }, node.attrs.label]],
  },
});

let preview: UseLinkPreview;
function Preview() {
  preview = useLinkPreview();
  return null;
}

test("a preview reads the link or mention after a delay", async () => {
  // a preview is read from the document: the link or mention an element draws, or the mention the selection is on, shown after the delay
  vi.useFakeTimers();
  const content = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "see " },
          { type: "text", text: "here", marks: [{ type: "link", attrs: { href: "https://a.com" } }, { type: "strong" }] },
          { type: "text", text: " " },
          { type: "mention", attrs: { id: "ada", label: "Ada" } },
          { type: "mention", attrs: { id: "doc", kind: "link", url: "https://a.com/doc" } },
        ],
      },
    ],
  };
  render(
    <Editor.Root extension={union(basicSetup(), mention)} defaultContent={content}>
      <Probe />
      <Editor.Content />
      <Preview />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(linkPopover.previewTargetAt(view, view.dom.querySelector("a strong, strong a")!)).toEqual({
    kind: "link",
    href: "https://a.com",
    text: "here",
    from: 5,
    to: 9,
  });
  expect(linkPopover.previewTargetAt(view, view.dom.querySelector("[data-slot=mention-label]")!)).toMatchObject({
    kind: "mention",
    id: "ada",
    label: "Ada",
    pos: 10,
  });
  // An untitled link mention is named by its address.
  expect(linkPopover.previewTargetAt(view, view.dom.querySelectorAll("[data-slot=mention-label]")[1]!)).toMatchObject({
    id: "doc",
    label: "https://a.com/doc",
  });
  expect(linkPopover.previewTargetAt(view, view.dom.querySelector("p")!)).toBe(null);
  // Without a link popover, the cursor in a link is a target; with one, the popover shows it.
  await cursor(6);
  expect(previewTargetOf(view.state)).toMatchObject({ kind: "link", href: "https://a.com" });
  expect(previewTargetOf(setup(extension, ({ a, doc, p }) => doc(p(a({ href: "https://a.com" }, "here")))).view.state)).toBe(null);

  await act(async () => {
    view.focus();
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 10)));
  });
  expect(preview.pending).toMatchObject({ kind: "mention", id: "ada" });
  expect(preview.open).toBe(false);
  await act(async () => void vi.advanceTimersByTime(500));
  expect(preview.open).toBe(true);
  expect(preview.target).toMatchObject({ kind: "mention", id: "ada" });
  // A key that leaves the selection where it is keeps it; Escape closes it.
  await act(async () => void view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift" })));
  expect(preview.open).toBe(true);
  await act(async () => void view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  expect(preview.open).toBe(false);
});

test("the pointer's card waits while its text is selected", async () => {
  // the pointer's card waits while text over its link is selected, the selection's toolbar being up
  vi.useFakeTimers();
  const matchMedia = window.matchMedia;
  window.matchMedia = ((query: string) => ({ matches: query === "(hover: hover)" })) as typeof window.matchMedia;
  try {
    render(
      <Editor.Root extension={extension} defaultContent={docOf(extension, ({ a, doc, p }) => doc(p("see ", a({ href: "https://a.com" }, "here"), " now")))}>
        <Probe />
        <Editor.Content />
        <Preview />
      </Editor.Root>,
    );
    await act(async () => {});
    const hover = () => act(async () => void view.dom.querySelector("a")!.dispatchEvent(new Event("pointerover", { bubbles: true })));
    await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2, 8))));
    await hover();
    await act(async () => void vi.advanceTimersByTime(500));
    expect(preview.open).toBe(false);
    // Text elsewhere selected leaves it be.
    await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 10, 13))));
    expect(preview.open).toBe(true);
    expect(preview.target).toMatchObject({ kind: "link", href: "https://a.com" });
  } finally {
    window.matchMedia = matchMedia;
  }
});
