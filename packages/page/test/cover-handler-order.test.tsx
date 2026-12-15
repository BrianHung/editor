// @vitest-environment jsdom
import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { definePageAttrs, pageAttrsOf } from "../src";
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

// header.tsx:123-124 spreads `{...props}` and then `{...slider}`, whose `onKeyDown` (and React Aria's
// move handlers) replace the app's while repositioning, rather than running after it and respecting
// `defaultPrevented`, the parts' rule (audit 20, A6).
test("PageHeader.Cover runs the app's onKeyDown while repositioning, and does nothing once it prevented the default", async () => {
  render(
    <Editor.Root extension={union(defineBasicExtension(), definePageAttrs())}>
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
  // Observed: 0 calls — the app's handler is replaced.
  expect(appKeyDown).toHaveBeenCalledTimes(2);
  // The app took Enter: the part doesn't save over it.
  expect(pageAttrsOf(view.state).coverPosition).toBe(50);
});
