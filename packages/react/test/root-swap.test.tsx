import { defineBasicExtension } from "@editor-components/basic";
import { defineCompartment, defineFacet, defineKeymap, facetValue, union } from "@editor-components/core";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView, useExtension } from "../src";

afterEach(cleanup);

const slot = defineCompartment();
const label = defineFacet<string, string>({ combine: (inputs) => inputs[0] ?? "" });
const extension = union(defineBasicExtension(), slot.of(label.of("tree")));
const keys = defineKeymap({ "Mod-j": () => true });

let view: EditorView;
function Probe() {
  const v = useEditorView();
  if (v) view = v;
  return null;
}
function Menu() {
  useExtension(keys);
  return null;
}

// The conventions: one that can only dispatch swaps a compartment's facet values in a transaction
// (`compartment.swap`); composer's docs show an app doing it on `view.dispatch`. Under Editor.Root,
// the next `useExtension` (a menu opening) resolves the tree with only the Root's own compartment
// contents, so the swap is silently undone.
test("a compartment swapped in a transaction under Editor.Root keeps its value when a part adds an extension", async () => {
  const tree = (menu: boolean) => (
    <Editor.Root extension={extension} defaultContent="<p>hi</p>">
      <Probe />
      {menu && <Menu />}
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(tree(false));
  await act(async () => {});
  await act(async () => void slot.swap(label.of("swapped"))(view.state, view.dispatch));
  expect(facetValue(view.state, label)).toBe("swapped");
  rerender(tree(true));
  await act(async () => {});
  expect(facetValue(view.state, label)).toBe("swapped");
});
