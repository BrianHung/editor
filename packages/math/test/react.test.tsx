import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineMath, mathEditing, openMath } from "../src";
import { defineMathViews, MathEditor } from "../src/react";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineMath(), defineMathViews());

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

async function mount(content: string) {
  render(
    <Editor.Root extension={extension} defaultContent={content}>
      <Probe />
      <Editor.Content />
      <MathEditor.Root>
        <MathEditor.Input />
        <MathEditor.Error />
        <MathEditor.Done />
      </MathEditor.Root>
    </Editor.Root>,
  );
  await act(async () => {});
}

const inline = () => document.querySelector("[data-math-inline]")!;

test("equations render with KaTeX, and an empty one is marked for its placeholder", async () => {
  await mount('<p>a <span data-math-inline data-latex="x^2">x^2</span></p><div data-math-block data-latex=""></div>');
  expect(inline().querySelector(".katex")).not.toBeNull();
  expect(inline().getAttribute("contenteditable")).toBe("false");
  const block = document.querySelector("[data-math-block]")!;
  expect(block.hasAttribute("data-empty")).toBe(true);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("opening an equation shows the editor; typing previews in place; Enter commits", async () => {
  await mount('<p>a <span data-math-inline data-latex="x">x</span></p>');
  await act(async () => {
    openMath(3)(view.state, view.dispatch);
  });
  const input = screen.getByRole("textbox", { name: "TeX" }) as HTMLTextAreaElement;
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe("x");
  expect(inline().hasAttribute("data-editing")).toBe(true);

  await act(async () => {
    fireEvent.change(input, { target: { value: "\\frac{1}{2}" } });
  });
  expect(inline().querySelector(".mfrac")).not.toBeNull();
  expect(view.state.doc.firstChild!.lastChild!.attrs.latex).toBe("x");

  await act(async () => {
    fireEvent.keyDown(input, { key: "Enter" });
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(view.state.doc.firstChild!.lastChild!.attrs.latex).toBe("\\frac{1}{2}");
});

test("TeX that doesn't parse shows KaTeX's message; Escape cancels to the source as it was", async () => {
  await mount('<p>a <span data-math-inline data-latex="y">y</span></p>');
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)));
  });
  await act(async () => {
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "Enter" })));
  });
  const input = screen.getByRole("textbox", { name: "TeX" });
  await act(async () => {
    fireEvent.change(input, { target: { value: "\\frac{" } });
  });
  expect(screen.getByRole("status").textContent).toMatch(/KaTeX parse error/);
  expect(inline().hasAttribute("data-invalid")).toBe(true);
  await act(async () => {
    fireEvent.keyDown(input, { key: "Escape" });
  });
  expect(mathEditing(view.state)).toBeNull();
  expect(view.state.doc.firstChild!.lastChild!.attrs.latex).toBe("y");
});

test("in a block equation Enter is a new line and ⌘Enter commits; Done commits too", async () => {
  await mount('<div data-math-block data-latex="a"></div>');
  await act(async () => {
    openMath(0)(view.state, view.dispatch);
  });
  const input = screen.getByRole("textbox", { name: "TeX" });
  expect(screen.getByRole("dialog", { name: "Block equation" })).not.toBeNull();
  await act(async () => {
    fireEvent.keyDown(input, { key: "Enter" });
  });
  expect(mathEditing(view.state)).not.toBeNull();
  await act(async () => {
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
  });
  expect(mathEditing(view.state)).toBeNull();

  await act(async () => {
    openMath(0)(view.state, view.dispatch);
  });
  await act(async () => {
    fireEvent.change(screen.getByRole("textbox", { name: "TeX" }), { target: { value: "b" } });
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
  });
  expect(view.state.doc.firstChild!.attrs.latex).toBe("b");
});
