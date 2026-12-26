import { StateEffect } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView, usePopup } from "@editor-components/react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { type MathEditMode, math as mathCommands } from "../src";
import { math, MathEditor } from "../src/react";
import { hasKatex, loadKatex } from "../src/react/render";
import { remoteEffect } from "@editor-components/core/binding";

afterEach(cleanup);

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** The parts in a bare dialog, as an app would put them in its own popover. */
function Popover() {
  const { open, target } = usePopup(math.editor);
  const block = !!target?.block;
  if (!open) return null;
  return (
    <div role="dialog" aria-label={block ? "Block equation" : "Inline equation"}>
      <MathEditor.Input />
      <MathEditor.ErrorMessage />
      <MathEditor.Done />
    </div>
  );
}

async function mount(content: string, edit: MathEditMode = "popover", inline = true) {
  render(
    <Editor.Root extensions={[basicSetup(), math({ edit, inline })]} defaultContent={content}>
      <Probe />
      <Editor.Content />
      <Popover />
    </Editor.Root>,
  );
  await act(async () => void (await loadKatex(document)));
}

const inline = () => document.querySelector("[data-node=math-inline]")!;
const part = (el: Element, slot: string) => el.querySelector(`[data-slot="math-${slot}"]`) as HTMLElement;
const input = () => screen.getByRole("textbox", { name: "Equation (LaTeX)" }) as HTMLTextAreaElement;
const run = (command: (s: typeof view.state, d: typeof view.dispatch) => boolean) => act(async () => void command(view.state, view.dispatch));

test("equations render after KaTeX loads, with MathML", async () => {
  // equations show their source until KaTeX loads, then render with MathML for screen readers; empty and invalid ones say so
  const loading = mount(
    "<p>a <span data-node='math-inline'>x^2</span> <span data-node='math-inline'></span> <span data-node='math-inline'>\\frac{</span></p><div data-node='math-block'></div><div data-node='math-block'>\\frac{</div>",
  );
  // KaTeX is imported with the first equation, not with the package.
  expect(inline().hasAttribute("data-loading")).toBe(true);
  expect(part(inline(), "render").textContent).toBe("x^2");
  await loading;
  const [ok, empty, invalid] = [...document.querySelectorAll("[data-node=math-inline]")] as [Element, Element, Element];
  expect(ok.hasAttribute("data-loading")).toBe(false);
  // Closed, the equation is one uneditable unit; its rendering has no editability of its own.
  expect(ok.getAttribute("contenteditable")).toBe("false");
  expect(part(ok, "render").hasAttribute("contenteditable")).toBe(false);
  expect(part(ok, "render").querySelector(".katex-mathml math annotation")?.textContent).toBe("x^2");
  // The source is the node's text, hidden while the equation is closed.
  expect(part(ok, "source").hidden).toBe(true);
  expect(part(ok, "source").textContent).toBe("x^2");
  expect(empty.hasAttribute("data-empty")).toBe(true);
  expect(part(empty, "render").textContent).toBe("New equation");
  expect(invalid.hasAttribute("data-invalid")).toBe(true);
  expect(part(invalid, "render").textContent).toBe("Invalid equation");
  const [emptyBlock, invalidBlock] = [...document.querySelectorAll("[data-node=math-block]")] as [Element, Element];
  expect(part(emptyBlock, "render").textContent).toBe("Add a TeX equation");
  expect(part(invalidBlock, "render").textContent).toMatch(/^KaTeX parse error/);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("with block equations only, inline HTML is text", async () => {
  // with block equations only, the views draw them and an inline equation's HTML is text
  await mount("<p>a <span data-node='math-inline'>x</span></p><div data-node='math-block'>x^2</div>", "popover", false);
  expect(document.querySelector("[data-node=math-inline]")).toBeNull();
  const block = document.querySelector("[data-node=math-block]")!;
  expect(part(block, "render").querySelector(".katex-mathml annotation")?.textContent).toBe("x^2");
  await run(mathCommands.openAt(view.state.doc.firstChild!.nodeSize));
  expect(screen.getByRole("dialog", { name: "Block equation" })).toBeTruthy();
});

test("the popover edits, previews and closes on Enter", async () => {
  // in a popover, typing edits the source and previews it; invalid TeX says so; Enter closes with the cursor after
  await mount("<p>a <span data-node='math-inline'>x</span>b</p>");
  await run(mathCommands.openAt(3));
  expect(inline().getAttribute("data-editing")).toBe("popover");
  expect(input().value).toBe("x");
  await act(async () => void fireEvent.change(input(), { target: { value: "\\frac{" } }));
  expect(inline().hasAttribute("data-invalid")).toBe(true);
  expect(document.querySelector("[data-slot=math-editor-error]")?.textContent).toMatch(/KaTeX parse error/);
  expect(input().getAttribute("aria-invalid")).toBe("true");
  await act(async () => void fireEvent.change(input(), { target: { value: "\\frac{1}{2}" } }));
  expect(part(inline(), "render").querySelector(".mfrac")).not.toBeNull();
  expect(view.state.doc.firstChild!.child(1).textContent).toBe("\\frac{1}{2}");
  await act(async () => void fireEvent.keyDown(input(), { key: "Enter" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(inline().hasAttribute("data-editing")).toBe(false);
  expect(view.state.selection.empty && view.state.selection.from).toBe(16);
});

test("a peer edit shows without moving the field's cursor", async () => {
  await mount("<p><span data-node='math-inline'>ab</span></p>");
  await run(mathCommands.openAt(1, { select: "end" }));
  input().setSelectionRange(1, 1);
  // Another peer types before it, in the same equation.
  await act(async () => void view.dispatch(StateEffect.add(view.state.tr.insertText("x", 2), remoteEffect.of(true))));
  expect(input().value).toBe("xab");
  expect(input().selectionStart).toBe(2);
});

test("in place, the source shows with a block's preview", async () => {
  // in place, the open equation shows its source where it was, and a block its preview under it
  await mount("<p>a <span data-node='math-inline'>x</span></p><div data-node='math-block'>y^2</div>", "in-place");
  await run(mathCommands.openAt(3, { select: "end" }));
  expect(inline().getAttribute("data-editing")).toBe("in-place");
  expect(part(inline(), "source").hidden).toBe(false);
  expect(part(inline(), "render").hidden).toBe(true);
  expect(screen.queryByRole("dialog")).toBeNull();
  await act(async () => void view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 9))));
  expect(mathCommands.editingOf(view.state)).toMatchObject({ block: true, latex: "y^2" });
  const block = document.querySelector("[data-node=math-block]")!;
  expect(part(block, "source").hidden).toBe(false);
  expect(part(block, "render").hidden).toBe(false);
  expect(part(inline(), "source").hidden).toBe(true);
});

test("KaTeX fonts load in every document drawing them", async () => {
  await loadKatex(document);
  const frame = document.implementation.createHTMLDocument("frame");
  expect(hasKatex(document)).toBe(true);
  expect(hasKatex(frame)).toBe(false);
  await loadKatex(frame);
  expect(hasKatex(frame)).toBe(true);
});
