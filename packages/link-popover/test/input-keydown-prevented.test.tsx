import { docOf } from "@editor-components/test-utils";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "@editor-components/react";
import { linkPopover } from "../src";
import { LinkPopover, useLinkPopover } from "../src/react";

Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect = () => new DOMRect();
afterEach(cleanup);

const extension = union(basicSetup(), linkPopover());
let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

// An app's own suggestion list over the field takes Escape (to close the list) and Enter (to pick)
// and prevents them: the part runs the app's onKeyDown first, and leaves a key it prevented alone.
function Popover() {
  const link = useLinkPopover();
  if (!link.open) return null;
  return (
    <LinkPopover.Root value={link}>
      <div {...link.popupProps}>{link.mode === "edit" ? <LinkPopover.Input onKeyDown={(e) => e.key === "Escape" && e.preventDefault()} /> : null}</div>
    </LinkPopover.Root>
  );
}

test("LinkPopover.Input respects a prevented onKeyDown", async () => {
  render(
    <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("some words")))}>
      <Probe />
      <Editor.Content />
      <Popover />
    </Editor.Root>,
  );
  await act(async () => view.dom.focus());
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5))));
  await act(async () => void linkPopover.openEditor(view.state, view.dispatch));
  const field = document.querySelector<HTMLInputElement>("[data-slot=link-popover-input]")!;
  await act(async () => void fireEvent.keyDown(field, { key: "Escape" }));
  expect(linkPopover.isEditorOpen(view.state)).toBe(true);
});
