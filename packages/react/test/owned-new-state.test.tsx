import { stateOf } from "@editor-components/test-utils";
import { useOwnedState } from "@editor-components/test-utils/react";
import { basicSetup } from "@editor-components/basic";
import { Compartment, createState, Facet, union } from "@editor-components/core";
import { ProseMirror } from "@handlewithcare/react-prosemirror";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { useMemo, useState } from "react";
import { afterEach, expect, test } from "vitest";
import { Editor, useCompartment, useEditorView } from "../src";

afterEach(cleanup);

const label = Facet.define<string, string>({ name: "label", combine: (values) => values[0] ?? "none" });
const slot = Compartment.define("label");
const extension = union(basicSetup(), slot.of(label.of("tree")));

let view: EditorView;
function Part() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  useCompartment(
    slot,
    useMemo(() => label.of("part"), []),
  );
  return null;
}

let reset: () => void;

/** An app that keeps the state and starts afresh after a send, as a chat box does: a new state for an empty box. */
function Owner() {
  const [initial] = useState(() => stateOf(extension, ({ doc, p }) => doc(p("hi"))));
  const { state, dispatchTransaction, replace } = useOwnedState(initial);
  reset = () => replace(createState(extension));
  return (
    <ProseMirror state={state} dispatchTransaction={dispatchTransaction}>
      <Editor.Content />
      <Part />
    </ProseMirror>
  );
}

test("useCompartment holds after the app sets a new state", async () => {
  // under a <ProseMirror> whose state is the app's, a part's useCompartment still holds after the app sets a new state
  render(<Owner />);
  await act(async () => {});
  expect(label.get(view.state)).toBe("part");
  await act(async () => reset());
  expect(label.get(view.state)).toBe("part");
});
