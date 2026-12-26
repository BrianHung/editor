import { Compartment, Facet } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { Editor, useEditorView, useExtension } from "../src";
import { useCopy } from "../src/utils";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const extension = basicSetup();
let view: EditorView;
function Probe() {
  const v = useEditorView();
  if (v) view = v;
  return null;
}

const slot = Compartment.define("slot");
const label = Facet.define<string, string>({ name: "label", combine: (inputs) => inputs[0] ?? "" });
function Hold({ value }: { value: string }) {
  // A stable extension, as useExtension's docs ask for.
  const [ext] = useState(() => label.of(value));
  useExtension(ext, { compartment: slot });
  return null;
}

test("a shared compartment returns to the still-mounted part", async () => {
  // two components holding one compartment: the later unmounting gives it back to the one still mounted, not the tree
  const tree = (b: boolean) => (
    <Editor.Root extensions={[extension, slot.of(label.of("tree"))]} defaultContent="<p>hi</p>">
      <Probe />
      <Hold value="a" />
      {b && <Hold value="b" />}
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(tree(true));
  await act(async () => {});
  expect(label.get(view.state)).toBe("b");
  rerender(tree(false));
  await act(async () => {});
  // "a" is still mounted and still asks for its value.
  expect(label.get(view.state)).toBe("a");
});

let copy!: (t: string) => void;
function Copier() {
  copy = useCopy().copy;
  return null;
}

test("useCopy leaves no timer after unmounting", async () => {
  vi.useFakeTimers();
  let resolve!: () => void;
  Object.defineProperty(navigator, "clipboard", { value: { writeText: () => new Promise<void>((r) => (resolve = r)) }, configurable: true });
  const { unmount } = render(<Copier />);
  copy("x");
  unmount();
  resolve();
  await Promise.resolve();
  await Promise.resolve();
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});
