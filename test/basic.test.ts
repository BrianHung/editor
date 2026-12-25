import { basicSetup } from "@editor-components/basic";
import { createState, deleteBackward, union } from "@editor-components/core";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { callout } from "@editor-components/extensions/callout";
import { type Builder, setup, stateOf, type Tagged, tagged } from "@editor-components/test-utils";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { undoInputRule } from "prosemirror-inputrules";
import { afterEach, expect, test, vi } from "vitest";

// Basic's page, where extensions' features meet the code block, a package above them: Markdown and
// Tab in code, HTML from elsewhere, and turning blocks around a captioned code block.

let current: ReturnType<typeof setup> | undefined;
const page = (content?: Parameters<typeof setup>[1]) => (current = setup(basicSetup(), content));
afterEach(() => current?.destroy());

test("``` makes a code block, and Backspace takes it back", () => {
  const { type, doc, run } = page();
  type("```");
  expect(doc()).toBe("doc(code_block)");
  expect(run(undoInputRule)).toBe(true);
  expect(doc()).toBe('doc(paragraph("```"))');
});

test("typed Markdown stays text in a code block", () => {
  const code = page();
  code.type("```");
  code.type("# **x**");
  expect(code.doc()).toBe('doc(code_block("# **x**"))');
});

test("Tab never leaves the page", () => {
  // Tab never leaves the page: it indents code, and is taken (doing nothing) in a paragraph
  const { type, press, doc } = page();
  type("plain");
  expect(press("Tab")).toBe(true);
  expect(doc()).toBe('doc(paragraph("plain"))');
  press("Enter");
  type("```");
  press("Tab");
  type("x");
  expect(doc()).toBe('doc(paragraph("plain"), code_block("  x"))');
  press("Shift-Tab");
  expect(doc()).toBe('doc(paragraph("plain"), code_block("x"))');
});

test("Tab and Shift+Tab indent selected code lines", () => {
  // Tab over selected lines of code indents each, and Shift+Tab takes one indent off each
  const { view, press, select, doc } = page("<pre><code>a\nb\n  c</code></pre>");
  select(1, view.state.doc.firstChild!.nodeSize - 1);
  press("Tab");
  expect(doc()).toBe('doc(code_block("  a\\n  b\\n    c"))');
  select(1, view.state.doc.firstChild!.nodeSize - 1);
  press("Shift-Tab");
  press("Shift-Tab");
  expect(doc()).toBe('doc(code_block("a\\nb\\nc"))');
  // A selection that ends just after a line break leaves the next line alone.
  select(1, 3);
  press("Tab");
  expect(doc()).toBe('doc(code_block("  a\\nb\\nc"))');
});

test("HTML from elsewhere comes in as these blocks", () => {
  const state = createState(basicSetup(), {
    content:
      '<h2>Plan</h2><ul><li><p>a</p></li></ul><ol start="3"><li><p>b</p></li></ol><div data-node="checklist-item" data-checked="true"><span data-slot="checklist-box"></span><div data-slot="checklist-text">done</div></div><pre data-language="ts"><code>x</code></pre><hr><p><b style="font-weight:normal">plain</b> <a href="https://e.com">link</a></p>',
  });
  expect(state.doc.toString()).toBe(
    'doc(heading("Plan"), bullet_list(list_item(paragraph("a"))), ordered_list(list_item(paragraph("b"))), checklist_item("done"), code_block("x"), horizontal_rule, paragraph("plain ", link("link")))',
  );
  expect(state.doc.child(2).attrs.order).toBe(3);
  expect(state.doc.child(3).attrs.checked).toBe(true);
  expect(state.doc.child(4).attrs.language).toBe("typescript");
  const odd = createState(basicSetup(), { content: '<ol start="x"><li><p>a</p></li></ol>' });
  expect(odd.doc.child(0).attrs.order).toBe(1);
});

test("code joined to a paragraph has hard breaks for lines", () => {
  // Backspace at the start of a code block joins its text to the line before: ProseMirror's join
  // turns the code's "\n"s into the schema's `linebreakReplacement` (hard_break).
  const extension = basicSetup();
  const { doc, p, pre } = tagged(extension);
  const ed = setup(extension, doc(p("A"), pre("<a>x\ny")));
  ed.run(deleteBackward);
  expect(ed.doc()).toBe('doc(paragraph("A"), paragraph("x", hard_break, "y"))');
  ed.destroy();
});

test("a run taking in a block keeps a later selection's text", () => {
  // a run that takes in the block holding a later one leaves that one's selection in its text
  const flat = union(flatListSetup(), callout());
  const f = tagged<"list" | "blockquote" | "code_figure" | "code_caption" | "code_block" | "heading" | "toggle_heading">(flat);
  const has = (builder: Builder | undefined): Builder => builder!;
  const bullet = (...content: Tagged[]) => has(f.list)({ kind: "bullet" }, ...content);
  const flatQuote = has(f.blockquote);
  const flatType = (id: string) => blockTypesOf(stateOf(flat, f.doc(f.p()))).find((each) => each.id === id)!.turnInto!;
  const codeFigure = has(f.code_figure);
  const caption = has(f.code_caption);
  const heading = has(f.heading);
  const titled = (...content: Tagged[]) =>
    has(f.toggle_heading)(heading({ level: 1 }, "<a>t"), flatQuote(codeFigure(has(f.code_block)("c"), caption("d")), f.p()), ...content);
  const warn = vi.spyOn(console, "warn");
  for (const start of [f.doc(titled(), f.p("p"), bullet(f.p("b<b>"))), f.doc(bullet(titled()), f.p("p"), bullet(f.p("b<b>")))]) {
    let state = stateOf(flat, start);
    const answer = flatType("bulleted-list")(state);
    expect(flatType("bulleted-list")(state, (tr) => (state = state.apply(tr)))).toBe(answer);
  }
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
});
