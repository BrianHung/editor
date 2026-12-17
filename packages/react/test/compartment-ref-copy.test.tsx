import { defineCompartment, defineFacet, facetValue, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { Editor, Part, useCompartment, useCopy, useEditorView } from "../src";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const extension = defineBasicExtension();
let view: EditorView;
function Probe() {
  const v = useEditorView();
  if (v) view = v;
  return null;
}

const slot = defineCompartment();
const label = defineFacet<string, string>({ combine: (inputs) => inputs[0] ?? "" });
function Hold({ value }: { value: string }) {
  // A stable extension, as useExtension's docs ask for.
  const [ext] = useState(() => label.of(value));
  useCompartment(slot, ext);
  return null;
}

test("two components holding one compartment: the later unmounting gives it back to the one still mounted, not the tree", async () => {
  const tree = (b: boolean) => (
    <Editor.Root extension={union(extension, slot.of(label.of("tree")))} defaultContent="<p>hi</p>">
      <Probe />
      <Hold value="a" />
      {b && <Hold value="b" />}
      <Editor.Content />
    </Editor.Root>
  );
  const { rerender } = render(tree(true));
  await act(async () => {});
  expect(facetValue(view.state, label)).toBe("b");
  rerender(tree(false));
  await act(async () => {});
  // "a" is still mounted and still asks for its value.
  expect(facetValue(view.state, label)).toBe("a");
});

const calls: unknown[] = [];
const own = (node: unknown) => void calls.push(node);
let renders = 0;
const partRef = { current: null as HTMLButtonElement | null };
function Thing() {
  const [, set] = useState(0);
  renders++;
  return (
    <Part render={<span ref={own} />}>
      <button type="button" ref={partRef} onClick={() => set((n) => n + 1)} />
    </Part>
  );
}

test("Part's merged ref is stable across renders: React doesn't detach and reattach it every render", async () => {
  const { container } = render(<Thing />);
  calls.length = 0;
  await act(async () => (container.querySelector("span") as HTMLElement).click());
  expect(renders).toBe(2);
  expect(calls).toEqual([]);
});

let copy!: (t: string) => void;
function Copier() {
  copy = useCopy().copy;
  return null;
}

test("useCopy leaves no timer behind when it unmounts before the clipboard answers", async () => {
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
