import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineImage, openMediaPickerAt } from "../src";
import { defineImageViews, type UseMediaPicker, useMediaPicker } from "../src/react";

afterEach(cleanup);

let view: EditorView;
let picker: UseMediaPicker;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  picker = useMediaPicker();
  return null;
}

test("the picker's upload of a file the block refuses changes nothing: its attributes go in only with the file", async () => {
  render(
    <Editor.Root extension={union(defineBasicExtension(), defineImage(), defineImageViews())} defaultContent='<figure><img src="https://a.example/a.png" alt="A chart"><figcaption></figcaption></figure>'>
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void openMediaPickerAt(0)(view.state, view.dispatch));
  const before = view.state.doc;
  // An image block refuses a PDF.
  await act(async () => picker.upload(new File(["%PDF"], "a.pdf", { type: "application/pdf" }), { alt: "Report" }));
  // Observed: the alt is written, as an undo step of its own, though no upload ran.
  expect(view.state.doc.firstChild!.attrs.alt).toBe("A chart");
  expect(view.state.doc.eq(before)).toBe(true);
});
