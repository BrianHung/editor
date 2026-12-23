import { effectListener, union } from "@editor-components/core";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { basicSetup } from "@editor-components/basic";
import { clipboard } from "@editor-components/extensions/clipboard";
import { blockJSON } from "@editor-components/extensions/clipboard/block-json";
import { collabPeers, setup, tagged } from "@editor-components/test-utils";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, describe, expect, test } from "vitest";
import { math, type MathEditMode } from "../src";
import { mathClipboardText } from "../src/editing";
import { codeBlock } from "@editor-components/code-block";

const docs = tagged<"code">(union(basicSetup(), math()));

let current: ReturnType<typeof setup> | undefined;
const page = (content?: Parameters<typeof setup>[1], edit: MathEditMode = "popover") =>
  (current = setup(union(basicSetup(), clipboard.sourceReader.of(blockJSON), math({ edit })), content));
afterEach(() => current?.destroy());

describe("typing dollar signs", () => {
  // [what is typed, into what (the cursor at its end), the document after]
  test.each([
    ["Type $$x^2$$ for another.", "<p></p>", 'doc(paragraph("Type ", math_inline("x^2"), " for another."))'],
    // The bug: the demo's line ends a code span in `$$`, and a match reached back into it.
    [
      "Type $$x^2$$ for another.",
      "<p>Type <code>$$x^2$$</code> for another.</p>",
      'doc(paragraph("Type ", code("$$x^2$$"), " for another.Type ", math_inline("x^2"), " for another."))',
    ],
    ["a $x$ b", "<p></p>", 'doc(paragraph("a ", math_inline("x"), " b"))'],
    ["$a$ and $b$", "<p></p>", 'doc(paragraph(math_inline("a"), " and ", math_inline("b")))'],
    ["It costs $5 and $10.", "<p></p>", 'doc(paragraph("It costs $5 and $10."))'],
    ["US$5 or 6$", "<p></p>", 'doc(paragraph("US$5 or 6$"))'],
    ["\\$x$ and $x\\$", "<p></p>", 'doc(paragraph("\\\\$x$ and $x\\\\$"))'],
    ["$ x$ and $x $", "<p></p>", 'doc(paragraph("$ x$ and $x $"))'],
    ["cost $$ $$$$", "<p></p>", 'doc(paragraph("cost $$ $$$$"))'],
    ["$$ ", "<p></p>", "doc(math_block)"],
    ["$x$", "<pre><code></code></pre>", 'doc(code_block("$x$"))'],
    ["`$x$` $y$", "<p></p>", 'doc(paragraph(code("$x$"), " ", math_inline("y")))'],
  ])("case %#", (typed, content, after) => {
    const { type, doc, view } = page(content);
    view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
    type(typed);
    expect(doc()).toBe(after);
  });

  test("in a code span, dollar signs stay text", () => {
    const { type, doc, select } = page(docs.doc(docs.p(docs.code("ab"))));
    select(2);
    type("$x$");
    expect(doc()).toBe('doc(paragraph(code("a$x$b")))');
  });

  test("$$ and Enter make an open block; Backspace reverts", () => {
    // $$ and Enter on an empty line makes a block equation, open; Backspace right after a conversion takes it back
    const { type, press, doc, view } = page(docs.doc(docs.p()));
    type("$$");
    press("Enter");
    expect(doc()).toBe("doc(math_block)");
    expect(math.editingOf(view.state)).toMatchObject({ pos: 0, block: true, select: "start" });

    const rule = page(docs.doc(docs.p()));
    rule.type("$$ ");
    rule.press("Backspace");
    expect(rule.doc()).toBe('doc(paragraph("$$ "))');
    rule.type("a $x$");
    expect(rule.doc()).toBe('doc(paragraph("$$ a ", math_inline("x")))');
    rule.press("Backspace");
    expect(rule.doc()).toBe('doc(paragraph("$$ a $x$"))');
  });
});

describe.each(["popover", "in-place"] as const)("edited %s", (edit) => {
  // a, the equation (its source "x" at 3), b
  const content = "<p>a<span data-node='math_inline'>x</span>b</p>";

  test("arrows open and leave inline equations from either side", () => {
    // an arrow key opens an inline equation from either side, and leaves it on either side
    const { press, select, view } = page(content, edit);
    select(2);
    press("ArrowRight");
    expect(math.editingOf(view.state)).toMatchObject({ pos: 2, edit, select: "start" });
    if (edit === "in-place") {
      expect(view.state.selection.from).toBe(3);
      // The browser moves the cursor through the source; at its end, the key leaves.
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)));
      press("ArrowRight");
      expect(math.editingOf(view.state)).toBeNull();
      expect(view.state.selection.from).toBe(5);
      press("ArrowLeft");
      expect(view.state.selection.from).toBe(4);
      expect(math.editingOf(view.state)?.select).toBe("end");
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
      press("ArrowLeft");
      expect(view.state.selection.from).toBe(2);
    } else {
      expect(view.state.selection).toBeInstanceOf(NodeSelection);
      // The popover's field leaves by the same command.
      math.closeTo("after")(view.state, view.dispatch);
      expect(view.state.selection.from).toBe(5);
      press("ArrowLeft");
      expect(math.editingOf(view.state)).toMatchObject({ pos: 2, select: "end" });
    }
  });

  test("Enter opens and closes a selected equation in one step", () => {
    // Enter on a selected equation opens it; Enter or Escape closes it with the cursor after; edits are one history
    const { press, view, doc, run } = page(content, edit);
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 2)));
    expect(press("Enter")).toBe(true);
    expect(math.editingOf(view.state)?.pos).toBe(2);
    run(math.setSource("x^2"));
    expect(doc()).toBe('doc(paragraph("a", math_inline("x^2"), "b"))');
    expect(press(edit === "in-place" ? "Enter" : "Escape")).toBe(true);
    expect(math.editingOf(view.state)).toBeNull();
    expect(view.state.selection.from).toBe(7);
    press("Mod-z");
    expect(doc()).toBe('doc(paragraph("a", math_inline("x"), "b"))');
    press("Mod-Shift-z");
    expect(doc()).toBe('doc(paragraph("a", math_inline("x^2"), "b"))');
  });

  test("an empty inline equation goes; Backspace selects first", () => {
    // an inline equation closed empty goes; Backspace after one selects it, then deletes it
    const { run, press, doc, view, select } = page(docs.doc(docs.p("a")), edit);
    select(2);
    run(math.insertInline);
    expect(math.editingOf(view.state)).toMatchObject({ pos: 2, latex: "" });
    press("Escape");
    expect(doc()).toBe('doc(paragraph("a"))');

    const next = page(content, edit);
    next.select(5);
    next.press("Backspace");
    expect(next.view.state.selection).toBeInstanceOf(NodeSelection);
    expect(math.editingOf(next.view.state)).toBeNull();
    next.press("Backspace");
    expect(next.doc()).toBe('doc(paragraph("ab"))');
  });

  test("two people editing one equation's source merge", () => {
    const extension = union(basicSetup(), math({ edit }));
    const { peers, sync } = collabPeers("<p>a<span data-node='math_inline'>x</span>b</p>", { ann: extension, bo: extension });
    const [ann, bo] = peers as [(typeof peers)[0], (typeof peers)[0]];
    for (const [peer, latex] of [
      [ann, "x+1"],
      [bo, "2x"],
    ] as const) {
      peer.edit((state) => {
        let tr = state.tr;
        math.openAt(2)(state, (t) => void (tr = t));
        return tr;
      });
      peer.edit((state) => {
        let tr = state.tr;
        math.setSource(latex)(state, (t) => void (tr = t));
        return tr;
      });
    }
    sync();
    expect(ann.state.doc.toString()).toBe('doc(paragraph("a", math_inline("2x+1"), "b"))');
    expect(bo.state.doc.toJSON()).toEqual(ann.state.doc.toJSON());
  });
});

test("plain-text copy wraps whole equations in $$", () => {
  // plain text on the clipboard has each whole equation in double dollar signs, as Notion reads them, and part of one as just its source
  const { view } = page("<p>a <span data-node='math_inline'>x^2</span> b</p><div data-node='math_block'>\\int f</div>");
  const { doc } = view.state;
  expect(mathClipboardText(doc.slice(0, doc.content.size))).toBe("a $$x^2$$ b\n\n$$\n\\int f\n$$");
  expect(mathClipboardText(doc.slice(4, 6))).toBe("x^");
});

test("pasted KaTeX, MathML and wiki math become TeX", () => {
  // pasted KaTeX, MathML and Wikipedia math come in as their TeX; HTML out holds the source
  const tex = (s: string) => `<semantics><mrow></mrow><annotation encoding="application/x-tex">${s}</annotation></semantics>`;
  const html = [
    `<p>k <span class="katex"><span class="katex-mathml"><math>${tex("a+b")}</math></span><span class="katex-html">a+b</span></span>`,
    `<span class="katex-display"><span class="katex"><math>${tex("\\int f")}</math></span></span>`,
    '<p>w <span class="mwe-math-element"><math alttext="{\\displaystyle n}"></math><img class="mwe-math-fallback-image-inline" alt="n"></span></p>',
    '<div><span class="mwe-math-element"><math alttext="E"></math><img class="mwe-math-fallback-image-display" alt="E"></span></div>',
  ].join("");
  const { doc } = page(html);
  expect(doc()).toBe(
    'doc(paragraph("k ", math_inline("a+b")), math_block("\\\\int f"), paragraph("w ", math_inline("{\\\\displaystyle n}")), math_block("E"))',
  );
});

test("bare MathML comes in as its TeX, in a line or displayed", () => {
  const { doc } = page('<p>a <math alttext="x^2"><msup><mi>x</mi><mn>2</mn></msup></math> b</p><math display="block" alttext="E=mc^2"><mi>E</mi></math>');
  expect(doc()).toBe('doc(paragraph("a ", math_inline("x^2"), " b"), math_block("E=mc^2"))');
});

test("insertMathBlock replaces a line holding only an equation", () => {
  const { view, run, doc } = page("<p><span data-node='math_inline'>x^2</span></p><p>after</p>");
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 1)));
  run(math.insertBlock);
  expect(doc()).toBe('doc(math_block("x^2"), paragraph("after"))');
});

/** Notion's clipboard with one text block of these runs, and a block of `type` after it, pasted. */
function pasteNotion(view: EditorView, runs: unknown[], type?: { type: string; properties: Record<string, unknown> }) {
  const block = (value: unknown) => ({ value });
  const tree = { a: block({ type: "text", properties: { title: runs } }), ...(type && { b: block(type) }) };
  const json = JSON.stringify({ blocks: Object.keys(tree).map((id) => ({ blockId: id, blockSubtree: { block: tree } })) });
  const clipboardData = { getData: (kind: string) => (kind === "text/_notion-blocks-v3-production" ? json : "") };
  view.dom.dispatchEvent(Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData }));
}

test("exported equations paste as inline and block", () => {
  const { view, doc } = page(docs.doc(docs.p()));
  pasteNotion(view, [["Energy "], ["⁍", [["e", "E=mc^2"]]]], { type: "equation", properties: { title: [["\\int f"]] } });
  expect(doc()).toBe('doc(paragraph("Energy ", math_inline("E=mc^2")), math_block("\\\\int f"))');
});

describe("block equations only", () => {
  const blocksOnly = (content?: Parameters<typeof setup>[1]) =>
    (current = setup(union(basicSetup(), clipboard.sourceReader.of(blockJSON), math({ inline: false })), content));

  test("pasted inline math is TeX; displayed math a block", () => {
    // pasted inline math is its TeX in the line; displayed math is still a block equation
    const { view, doc } = blocksOnly(({ doc, p }) => doc(p()));
    const annotation = (s: string) => `<semantics><mrow></mrow><annotation encoding="application/x-tex">${s}</annotation></semantics>`;
    const html = [
      `<p>Energy <span class="katex"><span class="katex-mathml"><math>${annotation("E=mc^2")}</math></span><span class="katex-html">E=mc2</span></span> ok, `,
      '<math alttext="n"><mi>n</mi></math></p>',
      `<span class="katex-display"><span class="katex"><math>${annotation("\\int f")}</math></span></span>`,
    ].join("");
    const clipboardData = { getData: (type: string) => (type === "text/html" ? html : "") };
    view.dom.dispatchEvent(Object.assign(new Event("paste", { bubbles: true, cancelable: true }), { clipboardData }));
    expect(doc()).toBe('doc(paragraph("Energy E=mc^2 ok, n"), math_block("\\\\int f"))');
  });

  test("without the inline node, dollars stay text", () => {
    // there is no inline node: dollars in a line stay text, ⌘⌥E passes, and the block type is the only one
    const { view, type, press, doc } = blocksOnly(({ doc, p }) => doc(p()));
    expect(view.state.schema.nodes.math_inline).toBeUndefined();
    type("a $x$ and $$y$$");
    expect(doc()).toBe('doc(paragraph("a $x$ and $$y$$"))');
    expect(press("Mod-Alt-e")).toBe(false);
    expect(
      blockTypesOf(view.state)
        .filter((t) => t.group === "math")
        .map((t) => t.id),
    ).toEqual(["math-block"]);
  });

  test("block equations still open and close", () => {
    const { view, type, press, run, doc } = blocksOnly(({ doc, p }) => doc(p()));
    type("$$");
    press("Enter");
    expect(math.editingOf(view.state)).toMatchObject({ pos: 0, block: true });
    run(math.setSource("x^2"));
    press("Escape");
    expect(math.editingOf(view.state)).toBeNull();
    expect(doc()).toBe('doc(math_block("x^2"))');
  });

  test("an inline equation's HTML comes in as source", () => {
    const { doc } = blocksOnly("<p>a <span data-node='math_inline'>x</span> b</p><div data-node='math_block'>y</div>");
    expect(doc()).toBe('doc(paragraph("a x b"), math_block("y"))');
  });
});

test("each popover opening is an event, never kept", () => {
  // each opening in a popover is an event, the same equation opened again included, and nothing keeps it
  const opened: number[] = [];
  const { view, run, destroy } = setup(
    union(
      basicSetup(),
      math(),
      effectListener(math.opened, (pos) => opened.push(pos)),
    ),
    '<p>a <span data-node="math_inline">x</span> b</p>',
  );
  run(math.openAt(3));
  run(math.close);
  run(math.openAt(3));
  expect(opened).toEqual([3, 3]);
  expect(math.editingOf(view.state)).not.toHaveProperty("opened");
  // Asked without dispatch, it opens nothing, so nothing hears of it.
  math.openAt(3)(view.state);
  expect(opened).toEqual([3, 3]);
  destroy();
});

describe("code-block's commands leave an equation alone", () => {
  const orders = {
    "basic first": () => union(basicSetup(), math({ edit: "in-place" })),
    "math first": () => union(math({ edit: "in-place" }), basicSetup()),
  };
  test.each(Object.entries(orders))("%s", (_, extension) => {
    const { view, select, press, doc } = (current = setup(extension(), '<div data-node="math_block">x^2</div>'));
    select(1);
    press("Backspace");
    expect(doc()).toBe('doc(math_block("x^2"))');
    expect(codeBlock.setLanguage("ts")(view.state)).toBe(false);
    expect(codeBlock.delete(view.state)).toBe(false);
  });
});
