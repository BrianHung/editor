import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { mediaBlock } from "../src";
import { image } from "../src/react";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

test("a refused picker upload changes nothing", async () => {
  // the picker's upload of a file the block refuses changes nothing: its attributes go in only with the file, and the picker stays
  render(
    <Editor.Root
      extensions={[basicSetup(), image()]}
      defaultContent='<figure><img src="https://a.example/a.png" alt="A chart"><figcaption></figcaption></figure>'
    >
      <Probe />
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  await act(async () => void mediaBlock.openPickerAt(0)(view.state, view.dispatch));
  const before = view.state.doc;
  // An image block refuses a PDF.
  await act(async () => void mediaBlock.replace(view, new File(["%PDF"], "a.pdf", { type: "application/pdf" }), 0, { alt: "Report" }));
  expect(view.state.doc.firstChild!.attrs.alt).toBe("A chart");
  expect(view.state.doc.eq(before)).toBe(true);
  expect(mediaBlock.picker().open(view.state)?.pos).toBe(0);
});
