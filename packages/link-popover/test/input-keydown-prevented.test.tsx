import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { defineLinkPopover, isLinkEditorOpen, openLinkEditor } from "../src";
import { LinkPopover, useLinkPopover } from "../src/react";

Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();
afterEach(cleanup);

const extension = union(defineBasicExtension(), defineLinkPopover());
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

// An app's own suggestion list over the field takes Escape (to close the list) and Enter (to pick)
// and prevents them. The part runs the app's onKeyDown first (mergeProps), but then acts anyway:
// Escape closes the whole popover, Enter submits the typed text.
function Popover() {
  const link = useLinkPopover();
  if (!link.open) return null;
  return (
    <LinkPopover.Root value={link}>
      <div {...link.popupProps}>
        {link.mode === "edit" ? <LinkPopover.Input onKeyDown={(e) => e.key === "Escape" && e.preventDefault()} /> : null}
      </div>
    </LinkPopover.Root>
  );
}

test("LinkPopover.Input leaves Escape alone when the app's onKeyDown prevents it", async () => {
  render(
    <Editor.Root extension={extension} defaultContent="<p>some words</p>">
      <Probe />
      <Editor.Content />
      <Popover />
    </Editor.Root>,
  );
  await act(async () => view.dom.focus());
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5))));
  await act(async () => void openLinkEditor(view.state, view.dispatch));
  const field = document.querySelector<HTMLInputElement>("[data-slot=link-popover-input]")!;
  await act(async () => void fireEvent.keyDown(field, { key: "Escape" }));
  // Actual: closed.
  expect(isLinkEditorOpen(view.state)).toBe(true);
});
