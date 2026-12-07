// @vitest-environment jsdom
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { undo } from "prosemirror-history";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { definePageAttrs, pageAttrs } from "../src";
import { PageHeader, PageHeaderLabels, type UsePageHeader, usePageHeader } from "../src/react";

afterEach(cleanup);

let view: EditorView;
let header: UsePageHeader;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  header = usePageHeader();
  return null;
}

test("a cover repositioned from the keyboard is saved in one undoable step, and its slider reads the labels given", async () => {
  render(
    <PageHeaderLabels.Provider value={{ coverPosition: "Position", coverPositionValue: (n) => `${n}%` }}>
      <Editor.Root extension={union(defineBasicExtension(), definePageAttrs())}>
        <PageHeader.Root>
          <PageHeader.Cover />
          <PageHeader.Icon />
          <Probe />
        </PageHeader.Root>
        <Editor.Content />
      </Editor.Root>
    </PageHeaderLabels.Provider>,
  );
  await act(async () => {});
  expect(document.querySelector("[data-page-header]")!.hasAttribute("data-cover")).toBe(false);
  await act(async () => void header.set({ cover: "/cover.jpg", icon: "🌱" }));
  expect(document.querySelector("[data-page-header]")!.hasAttribute("data-cover")).toBe(true);
  expect(document.querySelector("[data-page-icon]")!.textContent).toBe("🌱");

  await act(async () => header.reposition());
  const slider = screen.getByRole("slider", { name: "Position" });
  await act(async () => {
    fireEvent.keyDown(slider, { key: "ArrowUp" });
    fireEvent.keyDown(slider, { key: "ArrowUp" });
  });
  expect(slider.getAttribute("aria-valuetext")).toBe("60%");
  // Not saved while repositioning.
  expect(pageAttrs(view.state).coverPosition).toBe(50);
  await act(async () => void fireEvent.keyDown(slider, { key: "Enter" }));
  expect(pageAttrs(view.state).coverPosition).toBe(60);
  expect(screen.queryByRole("slider")).toBe(null);

  await act(async () => void undo(view.state, view.dispatch));
  expect(pageAttrs(view.state)).toMatchObject({ cover: "/cover.jpg", coverPosition: 50 });
});
