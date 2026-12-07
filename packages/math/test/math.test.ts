import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { NodeSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { cancelMath, commitMath, defineMath, insertMathBlock, insertMathInline, mathEditing, setMathDraft } from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: string) => (current = setup(union(defineBasicExtension(), defineMath()), content));
afterEach(() => current?.destroy());

test("$$x^2$$ in a line becomes inline math; a lone $$ and a space makes an open block equation, and after text stays text", () => {
  const { type, doc, view } = page();
  type("a $$x^2$$ b");
  expect(doc()).toBe('doc(paragraph("a ", math_inline, " b"))');
  expect(view.state.doc.firstChild!.child(1).attrs.latex).toBe("x^2");

  const next = page();
  next.type("$$ ");
  expect(next.doc()).toBe("doc(math_block)");
  expect(mathEditing(next.view.state)).toEqual({ pos: 0, draft: "", isNew: true });

  // After other text, or as $$$$, it stays text.
  const text = page();
  text.type("cost $$ ");
  text.type("$$$$");
  expect(text.doc()).toBe('doc(paragraph("cost $$ $$$$"))');
});

test("⌘⌥E turns the selection into inline math; with nothing selected it opens an empty one", () => {
  const { type, press, select, doc, view } = page();
  type("is e=mc^2 ok");
  select(4, 10);
  expect(press("Mod-Alt-e")).toBe(true);
  expect(doc()).toBe('doc(paragraph("is ", math_inline, " ok"))');
  expect(view.state.doc.firstChild!.child(1).attrs.latex).toBe("e=mc^2");
  expect(mathEditing(view.state)).toBeNull();

  select(view.state.doc.content.size - 1);
  press("Mod-Alt-e");
  expect(mathEditing(view.state)?.isNew).toBe(true);
});

test("a draft previews without touching the document, and commits as one undo step", () => {
  const { run, view, press, select } = page("<p>a</p>");
  select(2);
  run(insertMathInline());
  const before = view.state.doc;
  run(setMathDraft("\\a"));
  run(setMathDraft("\\alpha"));
  expect(view.state.doc).toBe(before);
  expect(mathEditing(view.state)?.draft).toBe("\\alpha");
  run(commitMath());
  expect(mathEditing(view.state)).toBeNull();
  expect(view.state.doc.firstChild!.lastChild!.attrs.latex).toBe("\\alpha");
  // The cursor is after the equation, so typing goes on from there.
  expect(view.state.selection.from).toBe(3);
  // A new equation and its first source are one step: undo takes it out, rather than leave it empty.
  press("Mod-z");
  expect(view.state.doc.toString()).toBe('doc(paragraph("a"))');
});

test("a new block equation committed later is still one undo step with its insertion", () => {
  vi.useFakeTimers();
  try {
    const { run, doc, press, type } = page("<p></p>");
    type("$$ ");
    run(setMathDraft("x^2"));
    vi.advanceTimersByTime(2000);
    run(commitMath());
    expect(doc()).toBe("doc(math_block)");
    press("Mod-z");
    expect(doc()).toBe("doc(paragraph)");
  } finally {
    vi.useRealTimers();
  }
});

test("an inline equation committed empty is removed; cancelling a new empty one removes it, an old one stays", () => {
  const { run, doc, view, press, select } = page("<p>a</p>");
  select(2);
  run(insertMathInline());
  run(commitMath());
  expect(doc()).toBe('doc(paragraph("a"))');

  select(2);
  run(insertMathInline());
  run(cancelMath());
  expect(doc()).toBe('doc(paragraph("a"))');

  select(2);
  run(insertMathInline());
  run(setMathDraft("y"));
  run(commitMath());
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 2)));
  expect(press("Enter")).toBe(true);
  expect(mathEditing(view.state)).toMatchObject({ pos: 2, draft: "y", isNew: false });
  run(setMathDraft("z"));
  run(cancelMath());
  expect(view.state.doc.firstChild!.lastChild!.attrs.latex).toBe("y");
});

test("insertMathBlock replaces an empty line, goes after a full one, stays in a list item, and turns inline math into a block", () => {
  const { run, doc, view, select } = page("<p>a</p><p></p>");
  select(4);
  run(insertMathBlock());
  expect(doc()).toBe('doc(paragraph("a"), math_block)');
  run(commitMath());

  select(1);
  run(insertMathBlock());
  expect(doc()).toBe('doc(paragraph("a"), math_block, math_block)');
  expect(mathEditing(view.state)?.pos).toBe(3);
  run(cancelMath());
  expect(doc()).toBe('doc(paragraph("a"), math_block)');

  const inline = page('<p>x <span data-math-inline data-latex="\\pi">\\pi</span></p>');
  inline.view.dispatch(inline.view.state.tr.setSelection(NodeSelection.create(inline.view.state.doc, 3)));
  inline.run(insertMathBlock());
  expect(inline.doc()).toBe('doc(paragraph("x "), math_block)');
  expect(inline.view.state.doc.lastChild!.attrs.latex).toBe("\\pi");

  // In a list item it stays in the item.
  const list = page("<ul><li><p>one</p></li><li><p>two</p></li></ul>");
  list.select(5);
  list.run(insertMathBlock());
  expect(list.doc()).toBe('doc(bullet_list(list_item(paragraph("one"), math_block), list_item(paragraph("two"))))');
});

test("an edit elsewhere keeps the open equation; deleting it closes the editor", () => {
  const { run, view } = page("<p>ab</p>");
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)));
  run(insertMathBlock());
  run(setMathDraft("q"));
  view.dispatch(view.state.tr.insertText("!", 1));
  expect(mathEditing(view.state)).toMatchObject({ pos: 5, draft: "q" });
  view.dispatch(view.state.tr.delete(5, 6));
  expect(mathEditing(view.state)).toBeNull();
});

test("a click on an equation opens it, even where its coordinates resolve to the text around it", () => {
  const { view } = page('<p>a <span data-math-inline data-latex="x^2"></span></p>');
  // KaTeX's glyphs reach past the equation's box: the browser hits the equation, the coordinates the paragraph.
  view.posAtCoords = () => ({ pos: 2, inside: 0 });
  const equation = view.dom.querySelector("[data-math-inline]")!;
  equation.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
  equation.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
  expect(mathEditing(view.state)).toMatchObject({ pos: 3, draft: "x^2" });
});

test("pasted KaTeX, MathML and Wikipedia math come in as their TeX; HTML out holds the source", () => {
  const tex = (s: string) => `<semantics><mrow></mrow><annotation encoding="application/x-tex">${s}</annotation></semantics>`;
  const html = [
    `<p>k <span class="katex"><span class="katex-mathml"><math>${tex("a+b")}</math></span><span class="katex-html">a+b</span></span>`,
    `<span class="katex-display"><span class="katex"><math>${tex("\\int f")}</math></span></span>`,
    '<p>w <span class="mwe-math-element"><math alttext="{\\displaystyle n}"></math><img class="mwe-math-fallback-image-inline" alt="n"></span></p>',
    '<div><span class="mwe-math-element"><math alttext="E"></math><img class="mwe-math-fallback-image-display" alt="E"></span></div>',
  ].join("");
  const { view, doc } = page(html);
  expect(doc()).toBe('doc(paragraph("k ", math_inline), math_block, paragraph("w ", math_inline), math_block)');
  const latex: string[] = [];
  view.state.doc.descendants((n) => void (n.attrs.latex !== undefined && latex.push(n.attrs.latex)));
  expect(latex).toEqual(["a+b", "\\int f", "{\\displaystyle n}", "E"]);
  expect(view.state.doc.textBetween(0, view.state.doc.content.size, "\n")).toContain("a+b");
});
