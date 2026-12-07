import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineMath, mathEditing, openMath } from "../src";
import { defineMathViews, MathEditor, useMathEditor } from "../src/react";
import { loadKatex } from "../src/react/render";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineMath(), defineMathViews());

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** The parts in a bare dialog, as an app would put them in its own popover. */
function Popover() {
  const { open, block } = useMathEditor();
  if (!open) return null;
  return (
    <div role="dialog" aria-label={block ? "Block equation" : "Inline equation"}>
      <MathEditor.Input />
      <MathEditor.Error />
      <MathEditor.Done />
    </div>
  );
}

async function mount(content: string) {
  render(
    <Editor.Root extension={extension} defaultContent={content}>
      <Probe />
      <Editor.Content />
      <Popover />
    </Editor.Root>,
  );
  await act(async () => void (await loadKatex()));
}

const inline = () => document.querySelector("[data-math-inline]")!;

test("equations show their source until KaTeX loads, then render with it; empty and invalid ones say so instead", async () => {
  const loading = mount(
    '<p>a <span data-math-inline data-latex="x^2"></span> <span data-math-inline data-latex=""></span> <span data-math-inline data-latex="\\frac{"></span></p><div data-math-block data-latex=""></div><div data-math-block data-latex="\\frac{"></div>',
  );
  // KaTeX is imported with the first equation, not with the package.
  expect(inline().hasAttribute("data-loading")).toBe(true);
  expect(inline().textContent).toBe("x^2");
  await loading;
  const [ok, empty, invalid] = [...document.querySelectorAll("[data-math-inline]")] as [Element, Element, Element];
  expect(ok.hasAttribute("data-loading")).toBe(false);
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

test("an open equation previews its draft in place; Enter commits it with the cursor after", async () => {
  await mount('<p>a <span data-math-inline data-latex="x"></span>b</p>');
  await run(openMath(3));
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

let editor: ReturnType<typeof useMathEditor>;
function Grab() {
  editor = useMathEditor();
  return null;
}

test("close() puts an inline equation back and keeps a block's edit; its anchor is the equation", async () => {
  render(
    <Editor.Root extension={extension} defaultContent='<p>a <span data-math-inline data-latex="x"></span></p><div data-math-block data-latex="y"></div>'>
      <Probe />
      <Grab />
      <Editor.Content />
      <Popover />
    </Editor.Root>,
  );
  await act(async () => {});
  await run(openMath(3));
  expect(editor.anchor?.contextElement).toBe(inline());
  await type("z");
  await act(async () => editor.close(false));
  expect(mathEditing(view.state)).toBeNull();
  expect(inline().getAttribute("data-latex")).toBe("x");

  await run(openMath(5));
  expect(editor.anchor?.contextElement).toBe(block());
  await type("w");
  await act(async () => editor.close(false));
  expect(mathEditing(view.state)).toBeNull();
  expect(block().getAttribute("data-latex")).toBe("w");
});
