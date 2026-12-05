import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NodeSelection, TextSelection } from "prosemirror-state";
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

test("equations render with KaTeX; empty and invalid ones say so instead", async () => {
  await mount(
    '<p>a <span data-math-inline data-latex="x^2"></span> <span data-math-inline data-latex=""></span> <span data-math-inline data-latex="\\frac{"></span></p><div data-math-block data-latex=""></div><div data-math-block data-latex="\\frac{"></div>',
  );
  const [ok, empty, invalid] = [...document.querySelectorAll("[data-math-inline]")] as [Element, Element, Element];
  expect(ok.querySelector(".katex")).not.toBeNull();
  expect(ok.getAttribute("contenteditable")).toBe("false");
  expect(empty.hasAttribute("data-empty")).toBe(true);
  expect(empty.textContent).toBe("New equation");
  expect(invalid.hasAttribute("data-invalid")).toBe(true);
  expect(invalid.textContent).toBe("Invalid equation");
  const [emptyBlock, invalidBlock] = [...document.querySelectorAll("[data-math-block]")] as [Element, Element];
  expect(emptyBlock.textContent).toBe("Add a TeX equation");
  expect(invalidBlock.textContent).toMatch(/^KaTeX parse error/);
  expect(screen.queryByRole("dialog")).toBeNull();
});

const input = () => screen.getByRole("textbox", { name: "Equation (LaTeX)" }) as HTMLTextAreaElement;
const block = () => document.querySelector("[data-math-block]")!;
const run = (command: (s: typeof view.state, d: typeof view.dispatch) => boolean) => act(async () => void command(view.state, view.dispatch));
const key = (target: Element, init: KeyboardEventInit) => act(async () => void fireEvent.keyDown(target, init));
const type = (value: string) => act(async () => void fireEvent.change(input(), { target: { value } }));

test("opening an equation selects all its TeX; typing previews in place; Enter commits with the cursor after it", async () => {
  await mount('<p>a <span data-math-inline data-latex="x"></span>b</p>');
  await run(openMath(3));
  expect(document.activeElement).toBe(input());
  expect([input().selectionStart, input().selectionEnd]).toEqual([0, 1]);
  expect(input().placeholder).toBe("E = mc^2");
  // The open equation is marked by the plugin's node decoration.
  expect(inline().hasAttribute("data-editing")).toBe(true);

  await type("\\frac{1}{2}");
  expect(inline().querySelector(".mfrac")).not.toBeNull();
  expect(view.state.doc.firstChild!.child(1).attrs.latex).toBe("x");

  await key(input(), { key: "Enter" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(inline().hasAttribute("data-editing")).toBe(false);
  expect(view.state.doc.firstChild!.child(1).attrs.latex).toBe("\\frac{1}{2}");
  expect(view.state.selection.empty && view.state.selection.from).toBe(4);
});

test("TeX that doesn't parse can't be committed; Escape puts an inline equation back as it was", async () => {
  await mount('<p>a <span data-math-inline data-latex="y"></span></p>');
  await act(async () => void view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3))));
  await act(async () => void view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "Enter" }))));
  await type("\\frac{");
  expect(screen.getByRole("status").textContent).toMatch(/KaTeX parse error/);
  expect(inline().hasAttribute("data-invalid")).toBe(true);
  expect(screen.getByRole("button", { name: "Done" }).getAttribute("aria-disabled")).toBe("true");
  await key(input(), { key: "Enter" });
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Done" })));
  expect(mathEditing(view.state)).not.toBeNull();

  await key(input(), { key: "Escape" });
  expect(mathEditing(view.state)).toBeNull();
  expect(view.state.doc.firstChild!.lastChild!.attrs.latex).toBe("y");
});

test("in a block, Shift-Enter is a new line and Enter commits, leaving the block selected; Escape keeps the edit", async () => {
  await mount('<div data-math-block data-latex="a"></div><p>b</p>');
  await run(openMath(0));
  expect(screen.getByRole("dialog", { name: "Block equation" })).not.toBeNull();
  expect(input().placeholder).toMatch(/begin\{cases\}/);
  await key(input(), { key: "Enter", shiftKey: true });
  expect(mathEditing(view.state)).not.toBeNull();
  await type("b");
  await key(input(), { key: "Enter" });
  expect(mathEditing(view.state)).toBeNull();
  expect(view.state.doc.firstChild!.attrs.latex).toBe("b");
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  expect(view.state.selection.from).toBe(0);

  await run(openMath(0));
  await type("c");
  await key(input(), { key: "Escape" });
  expect(view.state.doc.firstChild!.attrs.latex).toBe("c");
  expect(view.state.selection.from).toBe(0);
});

test("opening another equation, or moving the selection off one, closes it", async () => {
  await mount('<p>a <span data-math-inline data-latex="x"></span></p><div data-math-block data-latex="y"></div>');
  await run(openMath(3));
  await type("z");
  await run(openMath(5));
  expect(inline().hasAttribute("data-editing")).toBe(false);
  expect(inline().getAttribute("data-latex")).toBe("x");
  expect(block().hasAttribute("data-editing")).toBe(true);
  expect(screen.getAllByRole("dialog").map((d) => d.getAttribute("aria-label"))).toEqual(["Block equation"]);

  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1))));
  expect(mathEditing(view.state)).toBeNull();
  expect(block().hasAttribute("data-editing")).toBe(false);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("arrowing onto an inline equation opens it; arrowing on past its end leaves on that side", async () => {
  await mount('<p>a<span data-math-inline data-latex="x"></span>b</p>');
  const arrow = (k: string) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: k })));
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2))));
  await act(async () => void arrow("ArrowRight"));
  expect(mathEditing(view.state)?.pos).toBe(2);
  await type("xy");
  // The text is all selected at first, so the arrow only collapses it; at the end it leaves.
  input().setSelectionRange(2, 2);
  await key(input(), { key: "ArrowRight" });
  expect(mathEditing(view.state)).toBeNull();
  expect(view.state.doc.firstChild!.child(1).attrs.latex).toBe("xy");
  expect(view.state.selection.from).toBe(3);

  await act(async () => void arrow("ArrowLeft"));
  expect(mathEditing(view.state)?.pos).toBe(2);
  input().setSelectionRange(0, 0);
  await key(input(), { key: "ArrowLeft" });
  expect(mathEditing(view.state)).toBeNull();
  expect(view.state.selection.from).toBe(2);
});

test("clicking away puts an inline equation back, and keeps a block's edit", async () => {
  await mount('<p>a <span data-math-inline data-latex="x"></span></p><div data-math-block data-latex="y"></div>');
  await run(openMath(3));
  await type("z");
  await act(async () => void fireEvent.blur(input(), { relatedTarget: document.body }));
  expect(mathEditing(view.state)).toBeNull();
  expect(inline().getAttribute("data-latex")).toBe("x");

  await run(openMath(5));
  await type("w");
  await act(async () => void fireEvent.blur(input(), { relatedTarget: document.body }));
  expect(mathEditing(view.state)).toBeNull();
  expect(block().getAttribute("data-latex")).toBe("w");
});
