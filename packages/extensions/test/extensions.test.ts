import { createState, isMarkActive, union } from "@editor-components/core";
import { undoInputRule } from "prosemirror-inputrules";
import { afterEach, describe, expect, test } from "vitest";
import {
  defineBasicExtension,
  defineBlockquote,
  defineDoc,
  defineParagraph,
  definePlaceholder,
  defineText,
  defineTrigger,
  insertTable,
  openTrigger,
  setLink,
  setMenuKeys,
  unsetLink,
} from "../src";
import { setup } from "./helpers";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: string) => (current = setup(defineBasicExtension(), content));
afterEach(() => current?.destroy());

describe("the basic page", () => {
  test("has every block and mark, with the paragraph as the default block", () => {
    const { view, doc } = page();
    expect(Object.keys(view.state.schema.nodes)).toEqual(
      expect.arrayContaining([
        "doc",
        "text",
        "paragraph",
        "heading",
        "bullet_list",
        "ordered_list",
        "list_item",
        "toggle_list",
        "checklist_item",
        "blockquote",
        "code_block",
        "horizontal_rule",
        "hard_break",
        "table",
        "table_row",
        "table_cell",
      ]),
    );
    expect(Object.keys(view.state.schema.marks)).toEqual(["strong", "em", "underline", "strike", "code", "link"]);
    expect(doc()).toBe("doc(paragraph)");
  });
});

describe("Markdown as you type", () => {
  test.each([
    ["# ", "doc(heading)"],
    ["### ", "doc(heading)"],
    ["- ", "doc(bullet_list(list_item(paragraph)))"],
    ["1. ", "doc(ordered_list(list_item(paragraph)))"],
    ["[] ", "doc(checklist_item)"],
    ['" ', "doc(blockquote(paragraph))"],
    ["> ", "doc(toggle_list(list_item(paragraph)))"],
    ["```", "doc(code_block)"],
  ])("%j makes %s, and Backspace takes it back", (typed, made) => {
    const { type, doc, run } = page();
    type(typed);
    expect(doc()).toBe(made);
    expect(run(undoInputRule)).toBe(true);
    expect(doc()).toBe(`doc(paragraph("${typed.replace(/"/g, '\\"')}"))`);
  });

  test("`---` puts a divider above the line, and the cursor stays on it", () => {
    const { type, doc } = page();
    type("---");
    type("next");
    expect(doc()).toBe('doc(horizontal_rule, paragraph("next"))');
  });

  test("**bold**, *italic*, ~~strike~~ and `code`; what you type next is plain", () => {
    const { type, doc } = page();
    type("a **b** *i* ~~s~~ `c` end");
    expect(doc()).toBe('doc(paragraph("a ", strong("b"), " ", em("i"), " ", strike("s"), " ", code("c"), " end"))');
  });

  test("no Markdown inside code", () => {
    const { type, doc } = page();
    type("```");
    type("# **x**");
    expect(doc()).toBe('doc(code_block("# **x**"))');
  });

  test("a heading keeps its level from the #s typed", () => {
    const { type, view } = page();
    type("## Plan");
    expect(view.state.doc.firstChild!.attrs.level).toBe(2);
  });
});

describe("keys", () => {
  test("⌘B, ⌘I, ⌘U, ⌘⇧S and ⌘E toggle marks on the selection", () => {
    const { press, select, view } = page("<p>hello</p>");
    select(1, 6);
    for (const [key, mark] of [
      ["Mod-b", "strong"],
      ["Mod-i", "em"],
      ["Mod-u", "underline"],
      ["Mod-Shift-s", "strike"],
    ]) {
      expect(press(key!)).toBe(true);
      expect(isMarkActive(view.state, mark!)).toBe(true);
    }
    expect(press("Mod-e")).toBe(true);
    expect(isMarkActive(view.state, "code")).toBe(true);
  });

  test("Enter continues a list, and on an empty item leaves it", () => {
    const { type, press, doc } = page();
    type("- one");
    press("Enter");
    type("two");
    press("Enter");
    press("Enter");
    type("after");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("one")), list_item(paragraph("two"))), paragraph("after"))');
  });

  test("Tab nests a list item, Shift+Tab un-nests it", () => {
    const { type, press, doc } = page();
    type("- one");
    press("Enter");
    type("two");
    press("Tab");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("one"), bullet_list(list_item(paragraph("two"))))))');
    press("Shift-Tab");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("one")), list_item(paragraph("two"))))');
  });

  test("to-dos: Enter continues them unticked, ⌘Enter ticks, Enter on an empty one ends them", () => {
    const { type, press, doc } = page();
    type("[x] done");
    press("Enter");
    type("next");
    press("Mod-Enter");
    press("Enter");
    press("Enter");
    type("after");
    expect(doc()).toBe('doc(checklist_item("done"), checklist_item("next"), paragraph("after"))');
    expect(current!.view.state.doc.child(0).attrs.checked).toBe(true);
    expect(current!.view.state.doc.child(1).attrs.checked).toBe(true);
  });

  test("Tab never leaves the page: it indents code, and is taken (doing nothing) in a paragraph", () => {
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

  test("Tab in a table's last cell adds a row and moves into it", () => {
    const { view, type, press, run } = page();
    run(insertTable({ rows: 2, columns: 2 }));
    expect(view.state.doc.firstChild!.type.name).toBe("table");
    for (let i = 0; i < 3; i++) press("Tab");
    expect(view.state.doc.firstChild!.childCount).toBe(2);
    press("Tab");
    type("new");
    expect(view.state.doc.firstChild!.childCount).toBe(3);
    expect(view.state.doc.firstChild!.lastChild!.firstChild!.textContent).toBe("new");
  });

  test("Backspace at the start of a heading or to-do makes it text before it joins", () => {
    const { type, press, doc } = page();
    type("above");
    press("Enter");
    type("## Title");
    for (let i = 0; i < 5; i++) press("ArrowLeft");
    current!.select(8); // the heading's start
    press("Backspace");
    expect(doc()).toBe('doc(paragraph("above"), paragraph("Title"))');
  });

  test("⌘A selects the block's text, then the page", () => {
    const { press, view, select } = page("<p>one</p><p>two</p>");
    select(7);
    press("Mod-a");
    expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe("two");
    press("Mod-a");
    expect(view.state.selection.from).toBe(0);
    expect(view.state.selection.to).toBe(view.state.doc.content.size);
  });

  test("⌘Z undoes, ⌘⇧Z redoes", () => {
    const { type, press, doc } = page();
    type("hello");
    press("Mod-z");
    expect(doc()).toBe("doc(paragraph)");
    press("Mod-Shift-z");
    expect(doc()).toBe('doc(paragraph("hello"))');
  });
});

describe("links", () => {
  test("setLink links the selection; unsetLink takes it off the whole link from the cursor", () => {
    const { run, select, doc } = page("<p>read the guide</p>");
    select(10, 15);
    expect(run(setLink("https://example.com"))).toBe(true);
    expect(doc()).toBe('doc(paragraph("read the ", link("guide")))');
    select(12);
    expect(run(unsetLink())).toBe(true);
    expect(doc()).toBe('doc(paragraph("read the guide"))');
  });
});

describe("blockquote", () => {
  test("`> ` is a quote where there are no toggles (Markdown's and Slack's)", () => {
    const { type, doc } = (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineBlockquote())));
    type("> ");
    expect(doc()).toBe("doc(blockquote(paragraph))");
  });
});

describe("trigger", () => {
  test("`/` opens a menu whose query is what follows; its keys go to the menu; Escape closes it", () => {
    const { type, press, view } = (current = setup(
      union(defineBasicExtension(), defineTrigger({ chars: { "/": "slash", "@": "mention" }, spaced: ["mention"] })),
    ));
    type("/head");
    expect(openTrigger(view.state)).toEqual({ kind: "slash", query: "head", from: 1 });
    const keys: string[] = [];
    setMenuKeys(view, (k) => keys.push(k));
    press("ArrowDown");
    press("Enter");
    expect(keys).toEqual(["ArrowDown", "Enter"]);
    expect(current.doc()).toBe('doc(paragraph("/head"))');
    press("Escape");
    expect(openTrigger(view.state)).toBe(null);
  });

  test("only at the start or after a space; a mention's query may hold one space", () => {
    const { type, view } = (current = setup(union(defineBasicExtension(), defineTrigger({ chars: { "@": "mention" }, spaced: ["mention"] }))));
    type("a@b");
    expect(openTrigger(view.state)).toBe(null);
    type(" @Ada Lo");
    expect(openTrigger(view.state)?.query).toBe("Ada Lo");
  });
});

describe("placeholder", () => {
  test("shows on the empty block with the cursor, and can depend on the block", () => {
    const { view, type } = (current = setup(
      union(defineBasicExtension(), definePlaceholder({ text: (b) => (b.type === "heading" ? `Heading ${b.attrs.level}` : "Type '/' for commands") })),
    ));
    expect(view.dom.querySelector("[data-placeholder]")?.getAttribute("data-placeholder")).toBe("Type '/' for commands");
    type("## ");
    expect(view.dom.querySelector("[data-placeholder]")?.getAttribute("data-placeholder")).toBe("Heading 2");
    type("x");
    expect(view.dom.querySelector("[data-placeholder]")).toBe(null);
  });
});

describe("parsing", () => {
  test("HTML from elsewhere comes in as these blocks", () => {
    const state = createState(defineBasicExtension(), {
      content:
        '<h2>Plan</h2><ul><li><p>a</p></li></ul><ol start="3"><li><p>b</p></li></ol><div data-checklist data-checked="true"><span data-checklist-box></span><div data-checklist-text>done</div></div><pre data-language="ts"><code>x</code></pre><hr><p><b style="font-weight:normal">plain</b> <a href="https://e.com">link</a></p>',
    });
    expect(state.doc.toString()).toBe(
      'doc(heading("Plan"), bullet_list(list_item(paragraph("a"))), ordered_list(list_item(paragraph("b"))), checklist_item("done"), code_block("x"), horizontal_rule, paragraph("plain ", link("link")))',
    );
    expect(state.doc.child(2).attrs.order).toBe(3);
    expect(state.doc.child(3).attrs.checked).toBe(true);
    expect(state.doc.child(4).attrs.language).toBe("ts");
  });
});
