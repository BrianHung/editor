import { stateOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { Compartment, createState, Facet, facetValue, union } from "@editor-components/core";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { afterEach, expect, test } from "vitest";
import { Editor, useCompartment } from "../src";

afterEach(cleanup);

const label = Facet.define<string, string>({ name: "label", combine: (values) => values[0] ?? "none" });
const slot = Compartment.define("label");
const extension = union(basicSetup(), slot.of(label.of("tree")));

function Part() {
  useCompartment(
    slot,
    useMemo(() => label.of("part"), []),
  );
  return null;
}

let view: EditorView;
let reset: () => void;

/** An owner that starts afresh after a send, as a chat box does: a new state for an empty box. */
function Owner() {
  const [initial] = useState(() => stateOf(extension, ({ doc, p }) => doc(p("hi"))));
  const [state, setState] = useState<EditorState>(initial);
  const [owned, setOwned] = useState<EditorView | null>(null);
  const mount = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const made: EditorView = new EditorView(mount.current, {
      state: initial,
      dispatchTransaction: (tr) => {
        made.updateState(made.state.apply(tr));
        setState(made.state);
      },
    });
    view = made;
    reset = () => {
      made.updateState(createState(extension));
      setState(made.state);
    };
    setOwned(made);
    return () => made.destroy();
  }, [initial]);
  return (
    <>
      <div ref={mount} />
      <Editor.Provider view={owned} state={state}>
        <Part />
      </Editor.Provider>
    </>
  );
}

test("useCompartment holds after the owner sets a new state", async () => {
  // under Editor.Provider, a part's useCompartment still holds after the owner sets a new state
  render(<Owner />);
  await act(async () => {});
  expect(facetValue(view.state, label)).toBe("part");
  await act(async () => reset());
  expect(facetValue(view.state, label)).toBe("part");
});
