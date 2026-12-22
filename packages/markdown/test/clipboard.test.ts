import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import type { Slice } from "prosemirror-model";
import { AllSelection, TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test } from "vitest";
import { markdownCopy, markdownPaste, looksLikeMarkdown, markdownSlice } from "../src";
import { everything, page } from "./setup";

/** Paste plain text, as from a Markdown file: no HTML with it. */
const paste = (view: ReturnType<typeof setup>["view"], text: string) => {
  const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
    clipboardData: { getData: (type: string) => (type === "text/plain" ? text : "") },
  });
  view.dom.dispatchEvent(event);
};

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const editor = (content: Parameters<typeof setup>[1] = ({ doc, p }) => doc(p()), base = everything()) =>
  (current = setup(union(base, markdownPaste(), markdownCopy()), content));

describe("pasting Markdown", () => {
  test("becomes headings, lists, to-dos, code, tables, marks", () => {
    const { view, doc, select } = editor();
    select(1);
    paste(
      view,
      [
        "# Plan",
        "",
        "- [x] Write",
        "- [ ] Ship",
        "",
        "1. **One** and [a link](https://example.com)",
        "",
        "```ts",
        "const a = 1;",
        "```",
        "",
        "| A | B |",
        "| - | - |",
        "| 1 | 2 |",
      ].join("\n"),
    );
    const names = view.state.doc.content.content.map((n) => n.type.name);
    expect(names.slice(0, 6)).toEqual(["heading", "checklist_item", "checklist_item", "ordered_list", "code_block", "table"]);
    expect(view.state.doc.child(1).attrs.checked).toBe(true);
    expect(view.state.doc.child(4).attrs.language).toBe("typescript");
    expect(doc()).toContain('strong("One")');
    expect(doc()).toContain("link");
  });

  test("plain text and code paste as is; inline Markdown joins", () => {
    // a line of plain text, or text in code, is pasted as it is; inline Markdown joins the line
    const plain = editor(({ doc, p }) => doc(p("ab")));
    plain.select(2);
    paste(plain.view, "plain words");
    expect(plain.doc()).toBe('doc(paragraph("aplain wordsb"))');
    const inline = editor(({ doc, p }) => doc(p("ab")));
    inline.select(2);
    paste(inline.view, "**bold**");
    expect(inline.doc()).toBe('doc(paragraph("a", strong("bold"), "b"))');
    const code = editor('<pre data-language="md"><code>x</code></pre>');
    code.select(2);
    paste(code.view, "# not a heading");
    expect(code.doc()).toBe('doc(code_block("x# not a heading"))');
  });

  test("on a page, the title the parse adds isn't pasted", () => {
    const { view, select } = editor("<h1 data-node='title'>Title</h1><p></p>", page());
    select(view.state.doc.firstChild!.nodeSize + 1);
    paste(view, "## Sub\n\ntext");
    expect(view.state.doc.content.content.map((n) => n.type.name)).toEqual(["title", "heading", "paragraph"]);
  });

  test("markdownSlice joins one paragraph into the text around", () => {
    // markdownSlice: one paragraph on a page joins the text around it, its title left out
    const { view } = editor("<h1 data-node='title'>Title</h1><p>one two three</p>", page());
    const start = view.state.doc.firstChild!.nodeSize + 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, start + 4, start + 7)));
    view.dispatch(view.state.tr.replaceSelection(markdownSlice(view.state, "**2**")));
    expect(view.state.doc.child(1).toString()).toBe('paragraph("one ", strong("2"), " three")');
    expect(view.state.doc.childCount).toBe(2);
  });

  test("what reads as Markdown", () => {
    expect(looksLikeMarkdown(":::callout\nx\n:::")).toBe(true);
    expect(looksLikeMarkdown("$$\nx\n$$")).toBe(true);
    expect(looksLikeMarkdown("just words")).toBe(false);
  });
});

describe("copying as Markdown", () => {
  const copied = (view: ReturnType<typeof setup>["view"]) => {
    const slice: Slice = view.state.selection.content();
    return view.someProp("clipboardTextSerializer", (f) => f(slice, view)) ?? "";
  };

  test("the selected blocks, as Markdown", () => {
    const { view } = editor("<h2>Plan</h2><ul><li><p><strong>One</strong></p></li><li><p>Two</p></li></ul><div data-node='math_block'>x^2</div>");
    view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
    expect(copied(view)).toBe("## Plan\n\n- **One**\n- Two\n\n$$\nx^2\n$$");
  });

  test("part of one block is just its words", () => {
    const code = editor('<pre data-language="ts"><code>const answer = 42;</code></pre>');
    code.view.dispatch(code.view.state.tr.setSelection(TextSelection.create(code.view.state.doc, 7, 13)));
    expect(copied(code.view)).toBe("answer");
    const heading = editor(({ doc, h2 }) => doc(h2("hello world")));
    heading.view.dispatch(heading.view.state.tr.setSelection(TextSelection.create(heading.view.state.doc, 7, 12)));
    expect(copied(heading.view)).toBe("world");
    // Within a list item, still the line's text.
    const item = editor(({ doc, li, p, ul }) => doc(ul(li(p("one two")))));
    item.view.dispatch(item.view.state.tr.setSelection(TextSelection.create(item.view.state.doc, 7, 10)));
    expect(copied(item.view)).toBe("two");
  });

  test("lists, to-dos, quotes and tables", () => {
    const { view } = editor(
      [
        "<ul><li><p>One</p><ul><li><p>Nested</p></li></ul></li><li><p>Two</p></li></ul>",
        '<ol start="3"><li><p>Three</p></li><li><p>Four</p></li></ol>',
        '<div data-node="checklist_item" data-checked="true"><div data-slot="checklist-text">Done</div></div>',
        '<div data-node="checklist_item" data-checked="false"><div data-slot="checklist-text">Open</div></div>',
        "<blockquote><p>Quoted</p></blockquote>",
        "<table><tr><th>Name</th><th>Role</th></tr><tr><td>Ada</td><td>Engineer</td></tr></table>",
      ].join(""),
    );
    view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
    expect(copied(view)).toBe(
      [
        "- One",
        "  - Nested",
        "- Two",
        "",
        "3. Three",
        "4. Four",
        "",
        "- [x] Done",
        "- [ ] Open",
        "",
        "> Quoted",
        "",
        "| Name | Role |",
        "| --- | --- |",
        "| Ada | Engineer |",
      ].join("\n"),
    );
  });

  test("words inside a line, with their marks", () => {
    const { view } = editor(({ doc, em, p }) => doc(p("a ", em("bc"), " d")));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3, 7)));
    expect(copied(view)).toBe("*bc* d");
  });
});
