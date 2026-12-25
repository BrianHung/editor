import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { modeOf, mode } from "@editor-components/core";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView } from "../src";

afterEach(cleanup);

const extension = basicSetup();
let view: EditorView;
function Probe() {
  const v = useEditorView();
  if (v) view = v;
  return null;
}

// Root's `mode` prop puts `mode` in a compartment of its own, but `mode` always wraps
// the one module-level `modeCompartment`, which `mode.set` swaps. Once anything ran `mode.set`, that
// swap is carried across every later reconfigure (`withSwaps`), and it replaces what the Root's
// own compartment holds, so the controlled prop never takes effect again.
test("Editor.Root's mode prop still applies after mode.set", async () => {
  const tree = (mode: "edit" | "view" | "comment") => (
    <Editor.Root extensions={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hi")))} mode={mode}>
      <Probe />
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(tree("edit"));
  await act(async () => {});
  await act(async () => void mode.set("view")(view.state, view.dispatch));
  expect(modeOf(view.state)).toBe("view");
  rerender(tree("comment"));
  await act(async () => {});
  expect(modeOf(view.state)).toBe("comment");
});
