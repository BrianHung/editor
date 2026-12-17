// @vitest-environment jsdom
import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { pageAttrs, pageAttrsOf } from "../src";
import { PageHeader, type UsePageHeader, usePageHeader } from "../src/react";
import { useEditorView } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";

afterEach(cleanup);

let header: UsePageHeader;
let view: EditorView;
const appKeyDown = vi.fn((e: React.KeyboardEvent) => {
  // The app takes Enter itself (say, to save through its own API) and says so.
  if (e.key === "Enter") e.preventDefault();
});
function Header() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  header = usePageHeader();
  return (
    <PageHeader.Root value={header}>
      <PageHeader.Cover onKeyDown={appKeyDown} />
    </PageHeader.Root>
  );
}

// While repositioning, the cover runs the app's handlers first and leaves a key the app prevented
// alone, as every part does.
test("PageHeader.Cover respects a prevented onKeyDown", async () => {
  // PageHeader.Cover runs the app's onKeyDown while repositioning, and does nothing once it prevented the default
  render(
    <Editor.Root extension={union(basicSetup(), pageAttrs())}>
      <Header />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void header.set({ cover: "/cover.jpg" }));
  await act(async () => header.reposition());
  const slider = screen.getByRole("slider");
  await act(async () => void fireEvent.keyDown(slider, { key: "ArrowUp" }));
  await act(async () => void fireEvent.keyDown(slider, { key: "Enter" }));
  expect(appKeyDown).toHaveBeenCalledTimes(2);
  // The app took Enter: the part doesn't save over it.
  expect(pageAttrsOf(view.state).coverPosition).toBe(50);
});
