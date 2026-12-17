// @vitest-environment jsdom
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { undo } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { pageAttrs, pageAttrsOf } from "../src";
import { PageHeader, PageHeaderLabels, type UsePageHeader, usePageHeader } from "../src/react";

afterEach(cleanup);

let view: EditorView;
let header: UsePageHeader;
function Header() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  header = usePageHeader();
  return (
    <PageHeader.Root value={header}>
      <PageHeader.Cover />
      <PageHeader.Icon />
    </PageHeader.Root>
  );
}

test("a keyboard cover reposition is one undoable step", async () => {
  // a cover repositioned from the keyboard is saved in one undoable step, and its slider reads the labels given
  render(
    <PageHeaderLabels.Provider value={{ coverPosition: "Position", coverPositionValue: (n) => `${n}%` }}>
      <Editor.Root extension={union(basicSetup(), pageAttrs())}>
        <Header />
        <Editor.Content />
      </Editor.Root>
    </PageHeaderLabels.Provider>,
  );
  await act(async () => {});
  expect(document.querySelector("[data-slot=page-header]")!.hasAttribute("data-cover")).toBe(false);
  await act(async () => void header.set({ cover: "/cover.jpg", icon: "🌱" }));
  expect(document.querySelector("[data-slot=page-header]")!.hasAttribute("data-cover")).toBe(true);
  expect(document.querySelector("[data-slot=page-icon]")!.textContent).toBe("🌱");

  await act(async () => header.reposition());
  const slider = screen.getByRole("slider", { name: "Position" });
  await act(async () => {
    fireEvent.keyDown(slider, { key: "ArrowUp" });
    fireEvent.keyDown(slider, { key: "ArrowUp" });
  });
  expect(slider.getAttribute("aria-valuetext")).toBe("60%");
  // Not saved while repositioning.
  expect(pageAttrsOf(view.state).coverPosition).toBe(50);
  await act(async () => void fireEvent.keyDown(slider, { key: "Enter" }));
  expect(pageAttrsOf(view.state).coverPosition).toBe(60);
  expect(screen.queryByRole("slider")).toBe(null);

  await act(async () => void undo(view.state, view.dispatch));
  expect(pageAttrsOf(view.state)).toMatchObject({ cover: "/cover.jpg", coverPosition: 50 });
});
