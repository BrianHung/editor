import { docOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { Compartment, Facet, facetValue, keymap, union, Effect } from "@editor-components/core";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { Editor, useEditorView, useExtension } from "../src";

afterEach(cleanup);

const slot = Compartment.define();
const label = Facet.define<string, string>({ name: "label", combine: (inputs) => inputs[0] ?? "" });
const extension = union(basicSetup(), slot.of(label.of("tree")));
const keys = keymap.of({ "Mod-j": () => true });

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

// A compartment is reconfigured in a transaction (`compartment.reconfigure`), on `view.dispatch`.
// Under Editor.Root, the next `useExtension` (a menu opening) resolves the tree again, which must
// start from what the transaction put in the compartment, not only the Root's own contents.
test("a reconfigured compartment survives a part's extension", async () => {
  // a compartment reconfigured in a transaction under Editor.Root keeps its value when a part adds an extension
  const tree = (menu: boolean) => (
    <Editor.Root extension={extension} defaultContent={docOf(extension, ({ doc, p }) => doc(p("hi")))}>
      <Probe />
      {menu && <Menu />}
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(tree(false));
  await act(async () => {});
  await act(async () => void view.dispatch(Effect.add(view.state.tr, slot.reconfigure(label.of("swapped")))));
  expect(facetValue(view.state, label)).toBe("swapped");
  rerender(tree(true));
  await act(async () => {});
  expect(facetValue(view.state, label)).toBe("swapped");
});
