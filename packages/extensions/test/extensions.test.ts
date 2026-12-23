import { createState, isActive, parseContent, union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { undoInputRule } from "prosemirror-inputrules";
import { Slice } from "prosemirror-model";
import { type EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test } from "vitest";
import { type Builder, collabPeers, setup, tagged } from "@editor-components/test-utils";
import { baseKeymap } from "../src/base-keymap";
import { blockKeys } from "../src/block-keys";
import { blockquote } from "../src/blockquote";
import { callout } from "../src/callout";
import { doc } from "../src/doc";
import { focusMode } from "../src/focus-mode";
import { link } from "../src/link";
import { heading } from "../src/heading";
import { list } from "../src/list";
import { paragraph } from "../src/paragraph";
import { placeholder } from "../src/placeholder";
import { collapsibleHeading } from "../src/collapsible-heading";
import { collapsibleList } from "../src/collapsible-list";
import { folding } from "../src/folding";
import { EditorView } from "prosemirror-view";
import { trailingNode } from "../src/trailing-node";
import { typography } from "../src/typography";
import { basicSetup } from "@editor-components/basic";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: Parameters<typeof setup>[1]) => (current = setup(basicSetup(), content));
const { doc: d, p, ul, li } = tagged(basicSetup());
afterEach(() => current?.destroy());

describe("the basic page", () => {
  test("has every block and mark, paragraph as default", () => {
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
      ]),
    );
    expect(Object.keys(view.state.schema.marks)).toEqual(["strong", "em", "underline", "strike", "subscript", "superscript", "color", "link", "code"]);
    expect(doc()).toBe("doc(paragraph)");
  });
});

describe("Markdown as you type", () => {
  test.each([
    ["# ", "doc(heading)"],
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

  test('blockquote trigger ">" makes a quote, not a toggle', () => {
    // with `blockquote: { trigger: ">" }`, `> ` makes a quote and no toggle list, as in Markdown
    current = setup(union(doc(), paragraph(), list(), collapsibleList({ trigger: null }), blockquote({ trigger: ">" })));
    current.type("> ");
    expect(current.doc()).toBe("doc(blockquote(paragraph))");
  });

  test("`---` puts a divider above and keeps the cursor", () => {
    const { type, doc } = page();
    type("---");
    type("next");
    expect(doc()).toBe('doc(horizontal_rule, paragraph("next"))');
  });

  test("Markdown marks apply and stop at the closing delimiter", () => {
    const { type, doc } = page();
    type("a **b** *i* ~~s~~ `c` end");
    expect(doc()).toBe('doc(paragraph("a ", strong("b"), " ", em("i"), " ", strike("s"), " ", code("c"), " end"))');
  });

  test("**…** over a line break or an existing mark keeps both", () => {
    const { view, type, doc } = page(({ br, doc, em, p }) => doc(p("**a", br(), "b ", em("c"), "*")));
    view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
    type("*");
    expect(doc()).toBe('doc(paragraph(strong("a"), strong(hard_break), strong("b "), strong(em("c"))))');
  });

  test("no Markdown or typography in code", () => {
    const { type, doc, select } = (current = setup(union(basicSetup(), typography()), ({ code, doc, p }) => doc(p(code("ab")))));
    select(2);
    type("**x**->");
    expect(doc()).toBe('doc(paragraph(code("a**x**->b")))');
    const code = page();
    code.type("```");
    code.type("# **x**");
    expect(code.doc()).toBe('doc(code_block("# **x**"))');
  });

  test("a heading keeps its level from the #s typed", () => {
    const { type, view } = page();
    type("## Plan");
    expect(view.state.doc.firstChild!.attrs.level).toBe(2);
  });

  test("#### and ⌘⌥4 make level 4; ##### stays text", () => {
    // #### and ⌘⌥4 make a level-4 heading, as in Notion; #####, past the four offered, stays text
    const { type, press, view, destroy } = page();
    type("#### Detail");
    expect(view.state.doc.firstChild!.attrs.level).toBe(4);
    press("Mod-Alt-4");
    expect(view.state.doc.firstChild!.type.name).toBe("paragraph");
    press("Mod-Alt-4");
    expect(view.state.doc.firstChild!.attrs.level).toBe(4);
    destroy();
    const five = page();
    five.type("##### x");
    expect(five.view.state.doc.firstChild!.type.name).toBe("paragraph");
  });

  test("headings keep levels 5 and 6 from HTML", () => {
    const { view } = page("<h4>a</h4><h6>b</h6>");
    expect([view.state.doc.child(0).attrs.level, view.state.doc.child(1).attrs.level]).toEqual([4, 6]);
    expect(htmlOf(view.state.doc)).toBe("<h4>a</h4><h6>b</h6>");
  });
});

describe("keys", () => {
  const keepFirstHeading = union(doc(), paragraph(), heading(), blockKeys({ keepFirstHeading: true }), baseKeymap());
  const tabNests = union(doc(), paragraph(), list(), collapsibleList(), blockKeys({ tabNests: true }), baseKeymap());

  test("⌘B, ⌘I, ⌘U, ⌘⇧S and ⌘E toggle marks on the selection", () => {
    const { press, view } = page(d(p("<a>hello<b>")));
    for (const [key, mark] of [
      ["Mod-b", "strong"],
      ["Mod-i", "em"],
      ["Mod-u", "underline"],
      ["Mod-Shift-s", "strike"],
    ]) {
      expect(press(key!)).toBe(true);
      expect(isActive(view.state, mark!)).toBe(true);
    }
    expect(press("Mod-e")).toBe(true);
    expect(isActive(view.state, "code")).toBe(true);
  });

  test("⌘E codes formatted text, keeping marks; again removes", () => {
    // ⌘E makes bold, italic, underlined and struck text code and keeps those marks, as Notion does; ⌘E again takes only the code off
    const { press, view, doc } = page("<p><strong><em><u><s>both</s></u></em></strong></p>");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5)));
    press("Mod-e");
    expect(doc()).toBe('doc(paragraph(strong(em(underline(strike(code("both")))))))');
    press("Mod-b");
    expect(doc()).toBe('doc(paragraph(em(underline(strike(code("both"))))))');
    press("Mod-e");
    expect(doc()).toBe('doc(paragraph(em(underline(strike("both")))))');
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

  test("Backspace at a nested item's start steps it out", () => {
    // Backspace at a nested item's start makes it text under its parent, then moves it out, then joins it above
    const { press, doc, select } = page(d(ul(li(p("a"), ul(li(p("<a>b"))))), p("c")));
    press("Backspace");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a"), paragraph("b"))), paragraph("c"))');
    press("Backspace");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a"))), paragraph("b"), paragraph("c"))');
    press("Backspace");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("ab"))), paragraph("c"))');
    select(current!.view.state.doc.content.size - 2);
    press("Backspace");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("abc"))))');
  });

  test("“1. ” in a bulleted item makes the list numbered", () => {
    const { type, press, doc } = page();
    type("- one");
    press("Enter");
    type("1. ");
    expect(doc()).toBe('doc(ordered_list(list_item(paragraph("one")), list_item(paragraph)))');
  });

  test("to-do keys continue, tick and end the list", () => {
    // to-dos: Enter continues them unticked, ⌘Enter ticks, Enter on an empty one ends them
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

  test("Backspace at a to-do's start makes it text first", () => {
    const { type, press, doc, select } = page();
    type("above");
    press("Enter");
    type("[] task");
    select(8); // the to-do's start
    press("Backspace");
    expect(doc()).toBe('doc(paragraph("above"), paragraph("task"))');
  });

  test("Backspace at a heading's start joins at once", () => {
    const { press, doc, select } = page(({ doc, h2, p }) => doc(p("above"), h2("Title")));
    select(8);
    press("Backspace");
    expect(doc()).toBe('doc(paragraph("aboveTitle"))');
  });

  test("keepFirstHeading keeps the first heading on Backspace", () => {
    // with keepFirstHeading, Backspace at the start of the first block's heading leaves it a heading
    const { press, doc, select } = (current = setup(keepFirstHeading, ({ doc, h2 }) => doc(h2("Title"))));
    select(1);
    press("Backspace");
    expect(doc()).toBe('doc(heading("Title"))');
  });

  test("Enter on an empty toggle body line leaves the toggle", () => {
    const { type, press, doc } = page();
    type("> Why now");
    press("Enter");
    press("Enter");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph("Why now"))), paragraph)');
  });

  test("Enter in a toggle body line continues the body", () => {
    // Enter in a line of a toggle's body starts the next line there, not the next toggle
    const { type, press, doc } = page();
    type("> Why now");
    press("Enter");
    type("one");
    press("Enter");
    type("two");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph("Why now"), paragraph("one"), paragraph("two"))))');
  });

  test("Backspace on a toggle's only empty line returns to title", () => {
    // Backspace on a toggle's empty only line takes the line away, back to the end of its title
    const { type, press, doc } = page();
    type("> Why now");
    press("Enter");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph("Why now"), paragraph)))');
    press("Backspace");
    type("!");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph("Why now!"))))');
    const heading = page("<div data-node='toggle_heading'><h2>Plan</h2><p></p></div>");
    heading.select(8);
    heading.press("Backspace");
    heading.type("!");
    expect(heading.doc()).toBe('doc(toggle_heading(heading("Plan!")))');
  });

  test("Backspace at a nested toggle's start makes it text", () => {
    const { press, select, doc } = page("<ul data-node='toggle_list'><li><p>a</p><ul data-node='toggle_list'><li><p>b</p><p>c</p></li></ul></li></ul>");
    select(8);
    press("Backspace");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph("a"), paragraph("b"), paragraph("c"))))');
  });

  test("Backspace at a callout's start unwraps it", () => {
    const { press, select, doc } = (current = setup(
      union(basicSetup(), callout()),
      "<aside data-node='callout'><div data-slot='callout-body'><p>a</p><p>b</p></div></aside>",
    ));
    select(2);
    press("Backspace");
    expect(doc()).toBe('doc(paragraph("a"), paragraph("b"))');
  });

  test("Enter on an empty nested last line outdents the item", () => {
    const { press, doc } = page(d(ul(li(p("a"), ul(li(p("b"), p("<a>")))))));
    press("Enter");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a"), bullet_list(list_item(paragraph("b")))), list_item(paragraph)))');
  });

  test("continueOrLeaveList exits every list from an empty item", () => {
    const { run, doc } = page(d(ul(li(p("a"), ul(li(p("b")), li(p("<a>")))))));
    expect(run(list.continueOrExit)).toBe(true);
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a"), bullet_list(list_item(paragraph("b"))))), paragraph)');
  });

  test("tabNests: Tab moves a paragraph under the list above", () => {
    // with tabNests, Tab moves a paragraph under the list above, and does nothing under a paragraph
    const { press, doc, select } = (current = setup(tabNests, ({ doc, li, p, ul }) => doc(p("c"), p("d"), ul(li(p("a"))), p("b"))));
    select(5);
    press("Tab");
    expect(doc()).toBe('doc(paragraph("c"), paragraph("d"), bullet_list(list_item(paragraph("a"))), paragraph("b"))');
    select(14);
    press("Tab");
    expect(doc()).toBe('doc(paragraph("c"), paragraph("d"), bullet_list(list_item(paragraph("a"), paragraph("b"))))');
  });

  test("tabNests: Tab moves a first item into the toggle above", () => {
    // with tabNests, Tab on a list's first item moves it into the toggle above, joining the toggle's own list, and keeps the caret
    const { press, doc, select, view } = (current = setup(
      tabNests,
      "<ul data-node='toggle_list'><li><p>t</p></li></ul><ul><li><p>ab</p></li><li><p>c</p></li></ul>",
    ));
    select(11);
    press("Tab");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph("t"), bullet_list(list_item(paragraph("ab"))))), bullet_list(list_item(paragraph("c"))))');
    expect(view.state.doc.textBetween(view.state.selection.from - 1, view.state.selection.from)).toBe("a");
    select(view.state.doc.content.size - 4);
    press("Tab");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph("t"), bullet_list(list_item(paragraph("ab")), list_item(paragraph("c"))))))');
    expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.from + 1)).toBe("c");
  });

  test("⌘A selects the block's text, then the page", () => {
    const { press, view } = page(d(p("one"), p("t<a>wo")));
    press("Mod-a");
    expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe("two");
    press("Mod-a");
    expect(view.state.selection.from).toBe(0);
    expect(view.state.selection.to).toBe(view.state.doc.content.size);
  });
});

describe("links", () => {
  test("setLink links or repoints in one undo step each", () => {
    // setLink links the selection, or points the whole link at the cursor somewhere else, keeping its title; one undo step each
    const { view, run, select, press, doc } = page('<p>read the <a href="https://a.com" title="A">guide</a> now</p>');
    const anchor = () => view.dom.querySelector("a")!;
    select(12);
    expect(link.at(view.state)).toEqual({ from: 10, to: 15, href: "https://a.com" });
    select(8, 13);
    expect(link.at(view.state)).toBe(null);
    select(12);
    expect(run(link.set("https://b.com"))).toBe(true);
    expect([anchor().getAttribute("href"), anchor().title]).toEqual(["https://b.com", "A"]);
    expect(link.at(view.state)).toEqual({ from: 10, to: 15, href: "https://b.com" });
    press("Mod-z");
    expect(anchor().getAttribute("href")).toBe("https://a.com");
    select(16, 19);
    expect(run(link.set("https://c.com", { title: "C" }))).toBe(true);
    expect(doc()).toBe('doc(paragraph("read the ", link("guide"), " ", link("now")))');
    // A bare cursor outside a link has nothing to link.
    select(3);
    expect(run(link.set("https://d.com"))).toBe(false);
  });

  test("removeLink removes the cursor's link or all selected", () => {
    // removeLink takes off the whole link at the cursor, or every link in the selection
    const { run, select, press, doc } = page('<p><a href="https://a.com">one</a> <a href="https://b.com">two</a></p>');
    select(2);
    expect(run(link.remove)).toBe(true);
    expect(doc()).toBe('doc(paragraph("one ", link("two")))');
    press("Mod-z");
    select(1, 8);
    expect(run(link.remove)).toBe(true);
    expect(doc()).toBe('doc(paragraph("one two"))');
    expect(run(link.remove)).toBe(false);
  });

  test("a typed web address and space becomes a link", () => {
    // a web address typed and followed by a space becomes a link, without the punctuation after it; Backspace takes it back
    const { type, press, doc, view } = page();
    type("see www.example.com/a. ");
    expect(doc()).toBe('doc(paragraph("see ", link("www.example.com/a"), ". "))');
    expect(view.dom.querySelector("a")?.getAttribute("href")).toBe("https://www.example.com/a");
    press("Backspace");
    expect(doc()).toBe('doc(paragraph("see www.example.com/a. "))');
    const code = page(({ code, doc, p }) => doc(p(code("x"))));
    code.select(2);
    code.type(" https://e.com ");
    expect(code.doc()).toBe('doc(paragraph(code("x https://e.com ")))');
  });

  test("a URL pasted over text links it, not in code", () => {
    const { view, run, select, doc } = page(({ code, doc, p }) => doc(p("abc ", code("def"))));
    const paste = () => {
      const event = new Event("paste") as ClipboardEvent;
      Object.defineProperty(event, "clipboardData", { value: { getData: () => "https://example.com" } });
      return !!view.someProp("handlePaste", (f) => f(view, event, Slice.empty, false));
    };
    select(1, 4);
    expect(paste()).toBe(true);
    expect(doc()).toBe('doc(paragraph(link("abc"), " ", code("def")))');
    select(6, 9);
    expect(paste()).toBe(false);
    expect(run(link.set("https://example.com"))).toBe(false);
  });

  test("only safe href schemes are kept", () => {
    // only web, mail, phone and relative hrefs are kept, however a script link is written
    for (const bad of ["javascript:alert(1)", "java\tscript:alert(1)", " \u0001javascript:alert(1)", "data:text/html,x", ""])
      expect(link.isSafeURL(bad)).toBe(false);
    for (const good of ["/docs", "#top", "https://a.com", "mailto:a@b.co", "tel:123"]) expect(link.isSafeURL(good)).toBe(true);
    const { view, run, select, doc } = page('<p><a href="javascript:alert(1)">x</a> <a href="java&#9;script:alert(1)">y</a> <a href="/docs">z</a></p>');
    expect(doc()).toBe('doc(paragraph("x y ", link("z")))');
    select(1, 2);
    expect(run(link.set("javascript:alert(1)"))).toBe(false);
    expect(view.dom.querySelectorAll("a")).toHaveLength(1);
  });

  test("normalizeHref adds schemes and rejects scripts", () => {
    // normalizeHref adds https:// to bare domains and mailto: to addresses, and rejects script links
    expect(link.normalizeHref(" example.com/docs ")).toBe("https://example.com/docs");
    expect(link.normalizeHref("localhost:3000")).toBe("https://localhost:3000");
    expect(link.normalizeHref("ada@example.com")).toBe("mailto:ada@example.com");
    expect(link.normalizeHref("/docs#top")).toBe("/docs#top");
    for (const bad of ["javascript:alert(1)", "JavaScript:alert(1)", "two words", "", "guide"]) expect(link.normalizeHref(bad)).toBe(null);
  });
});

describe("hardening", () => {
  test("`---` as a list item's first line stays text", () => {
    const { type, doc } = page();
    type("- ---");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("---"))))');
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

  test("toggle arrows announce state; ⌘Enter folds", () => {
    // toggle lists: each arrow says whether its toggle is open, and ⌘Enter in a summary folds it
    const { view, type, press } = page();
    type("> summary");
    const li = () => view.dom.querySelector("ul[data-node=toggle_list] > li")!;
    const arrow = () => li().querySelector("[data-slot=toggle-button]")!;
    expect(arrow().getAttribute("aria-expanded")).toBe("true");
    expect(press("Mod-Enter")).toBe(true);
    expect(arrow().getAttribute("aria-expanded")).toBe("false");
    expect(li().hasAttribute("data-folded")).toBe(true);
    press("Mod-Enter");
    expect(arrow().getAttribute("aria-expanded")).toBe("true");
  });

  test("an empty toggle's arrow says it is empty", () => {
    const { view, type, press } = page();
    type("> summary");
    const arrow = () => view.dom.querySelector("[data-slot=toggle-button]")!;
    expect(arrow().hasAttribute("data-empty")).toBe(true);
    press("Mod-Enter");
    expect(arrow().hasAttribute("data-empty")).toBe(true);
    press("Mod-Enter");
    press("Enter");
    type("inside");
    expect(arrow().hasAttribute("data-empty")).toBe(false);
  });

  test("toggle headings: `> ` on a heading, Enter, folding", () => {
    // toggle headings: `> ` on a heading, Enter goes inside, and folded, Enter starts the text after it
    const { view, type, press, doc } = page();
    type("## ");
    type("> Plan");
    expect(doc()).toBe('doc(toggle_heading(heading("Plan")))');
    expect(view.dom.querySelector("[data-slot=toggle-placeholder]")).not.toBeNull();
    press("Enter");
    type("step");
    expect(doc()).toBe('doc(toggle_heading(heading("Plan"), paragraph("step")))');
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6)));
    press("Mod-Enter");
    expect(view.dom.querySelector("[data-slot=toggle-button]")!.getAttribute("aria-expanded")).toBe("false");
    press("Enter");
    type("after");
    expect(doc()).toBe('doc(toggle_heading(heading("Plan"), paragraph("step")), paragraph("after"))');
  });

  test("a toggle heading takes its section; Backspace releases", () => {
    // a heading turned into a toggle heading takes its section in; Backspace at its start lets it out
    const { run, select, press, doc } = page(({ doc, h2, h3, p }) => doc(h2("A"), p("a"), h3("B"), h2("C")));
    select(1);
    expect(run(collapsibleHeading.set({ level: 2 }))).toBe(true);
    expect(doc()).toBe('doc(toggle_heading(heading("A"), paragraph("a"), heading("B")), heading("C"))');
    select(2);
    expect(press("Backspace")).toBe(true);
    expect(doc()).toBe('doc(heading("A"), paragraph("a"), heading("B"), heading("C"))');
  });

  test("a keyed plugin given twice keeps the first options", () => {
    const twice = union(basicSetup(), trailingNode(), trailingNode({ type: "heading" }));
    const { view, doc } = (current = setup(twice, ({ doc, p }) => doc(p("a"))));
    view.dispatch(view.state.tr.insert(view.state.doc.content.size, view.state.schema.nodes.horizontal_rule!.create()));
    expect(doc()).toBe('doc(paragraph("a"), horizontal_rule, paragraph)');
  });
});

describe("the trailing paragraph", () => {
  const trailing = () => union(basicSetup(), trailingNode());

  test("is part of the edit that needed it for undo and redo", () => {
    const { view, press, doc } = (current = setup(trailing(), ({ doc, p }) => doc(p("a"))));
    view.dispatch(view.state.tr.insert(view.state.doc.content.size, view.state.schema.nodes.horizontal_rule!.create()));
    expect(doc()).toBe('doc(paragraph("a"), horizontal_rule, paragraph)');
    press("Mod-z");
    expect(doc()).toBe('doc(paragraph("a"))');
    press("Mod-Shift-z");
    expect(doc()).toBe('doc(paragraph("a"), horizontal_rule, paragraph)');
  });

  test("only the peer whose edit needs it adds it, once", () => {
    // two peers: only the one whose edit needs it adds it, and editing the end at once adds one, not two
    const { peers, sync } = collabPeers(({ doc, p, pre }) => doc(p("a"), pre("x")), { ada: trailing(), bo: trailing() });
    const [ada, bo] = peers as [(typeof peers)[number], (typeof peers)[number]];
    // The end of the last block's text.
    const end = (state: EditorState) => state.doc.content.size - 1;
    // Both type in the code block at the end: it was last before, so neither adds a paragraph.
    ada.edit((s) => s.tr.insertText("1", end(s)));
    bo.edit((s) => s.tr.insertText("2", end(s)));
    sync();
    expect(ada.state.doc.toString()).toBe('doc(paragraph("a"), code_block("x12"))');
    // Ada adds a divider at the end; her paragraph reaches Bo with it, and he adds none of his own.
    ada.edit((s) => s.tr.insert(s.doc.content.size, s.schema.nodes.horizontal_rule!.create()));
    bo.edit((s) => s.tr.insertText("3", 2));
    sync();
    expect(ada.state.doc.toString()).toBe('doc(paragraph("a3"), code_block("x12"), horizontal_rule, paragraph)');
    expect(bo.state.doc.toJSON()).toEqual(ada.state.doc.toJSON());
  });
});

describe("lists and quotes", () => {
  test("a toggle list survives HTML", () => {
    const { type, view } = page();
    type("> a");
    const back = parseContent(view.state.schema, htmlOf(view.state.doc));
    expect(back.toString()).toBe(view.state.doc.toString());
  });

  test("the numbered-list command turns a bulleted list into one", () => {
    const { run, select, doc } = page(({ doc, li, p, ul }) => doc(ul(li(p("a")))));
    select(3);
    expect(run(list.toggleOrdered)).toBe(true);
    expect(doc()).toBe('doc(ordered_list(list_item(paragraph("a"))))');
  });

  test("toggling a quote off around a list removes the quote", () => {
    const { run, select, doc } = page(({ doc, li, p, quote, ul }) => doc(quote(ul(li(p("a"))))));
    select(4);
    run(blockquote.toggle);
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a"))))');
  });
});

describe("placeholder", () => {
  test("shows on the empty cursor block and as aria-placeholder", () => {
    // shows on the empty block with the cursor, can depend on the block, and is the editor's aria-placeholder while it is empty
    const { view, type } = (current = setup(
      union(basicSetup(), placeholder({ text: (b) => (b.type === "heading" ? `Heading ${b.attrs.level}` : "Type '/' for commands") })),
    ));
    expect(view.dom.querySelector("[data-placeholder]")?.getAttribute("data-placeholder")).toBe("Type '/' for commands");
    expect(view.dom.getAttribute("aria-placeholder")).toBe("Type '/' for commands");
    type("## ");
    expect(view.dom.querySelector("[data-placeholder]")?.getAttribute("data-placeholder")).toBe("Heading 2");
    type("x");
    expect(view.dom.querySelector("[data-placeholder]")).toBe(null);
    expect(view.dom.hasAttribute("aria-placeholder")).toBe(false);
  });

  test("markEmptyBlock: false keeps only the aria-placeholder", () => {
    // markEmptyBlock: false leaves only the aria-placeholder, for an app that draws its own
    const { view } = (current = setup(union(basicSetup(), placeholder({ text: "Write…", markEmptyBlock: false }))));
    expect(view.dom.getAttribute("aria-placeholder")).toBe("Write…");
    expect(view.dom.querySelector("[data-placeholder]")).toBe(null);
  });
});

describe("parsing", () => {
  test("HTML from elsewhere comes in as these blocks", () => {
    const state = createState(basicSetup(), {
      content:
        '<h2>Plan</h2><ul><li><p>a</p></li></ul><ol start="3"><li><p>b</p></li></ol><div data-node="checklist_item" data-checked="true"><span data-slot="checklist-box"></span><div data-slot="checklist-text">done</div></div><pre data-language="ts"><code>x</code></pre><hr><p><b style="font-weight:normal">plain</b> <a href="https://e.com">link</a></p>',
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
});

describe("focus mode", () => {
  test("marks the cursor block only while on", () => {
    const s = setup(union(basicSetup(), focusMode()), ({ doc, p }) => doc(p("one"), p("two")));
    const focused = () => [...s.view.dom.querySelectorAll("[data-focused]")].map((el) => el.textContent);
    s.select(7);
    expect(focused()).toEqual([]);
    s.run(focusMode.toggle);
    expect(s.view.dom.hasAttribute("data-focus-mode")).toBe(true);
    expect(focused()).toEqual(["two"]);
    s.select(2);
    expect(focused()).toEqual(["one"]);
    s.run(focusMode.set(false));
    expect(focused()).toEqual([]);
    s.destroy();
  });
});

test("far-apart edits in one replace keep a toggle folded", () => {
  // two edits far apart in one whole-document replace keep the toggle between them folded
  const { peers, sync } = collabPeers(
    "<p>intro</p><ul data-node='toggle_list'><li><p>summary</p><p>body</p></li></ul><p>outro</p>",
    { ada: basicSetup(), bo: basicSetup() },
    { wholeDocument: true },
  );
  const [ada, bo] = peers as [(typeof peers)[number], (typeof peers)[number]];
  folding.toggleAt(8)(bo.state, (tr) => bo.edit(() => tr));
  // Before the toggle and after it, delivered to Bo as one replace.
  ada.edit((s) => s.tr.insertText("x", 1));
  ada.edit((s) => s.tr.insertText("y", s.doc.content.size - 1));
  sync();
  expect(bo.state.doc.textContent).toBe("xintrosummarybodyoutroy");
  expect(folding.isFolded(bo.state, 9)).toBe(true);
});

test("whole-document replacement keeps toggles folded", () => {
  // a binding that replaces the whole document on a remote keystroke (y-prosemirror) keeps the toggles folded here
  const { peers, sync } = collabPeers(
    "<p>intro</p><ul data-node='toggle_list'><li><p>summary</p><p>body</p></li></ul>",
    { ada: basicSetup(), bo: basicSetup() },
    { wholeDocument: true },
  );
  const [ada, bo] = peers as [(typeof peers)[number], (typeof peers)[number]];
  const view = new EditorView(document.createElement("div"), { state: bo.state });
  // Bo folds the toggle; folding is his own, not the document's.
  folding.toggleAt(8)(bo.state, (tr) => bo.edit(() => tr));
  ada.edit((s) => s.tr.insertText("x", 1));
  sync();
  view.updateState(bo.state);
  expect(bo.state.doc.firstChild?.textContent).toBe("xintro");
  expect(folding.isFolded(bo.state, 9)).toBe(true);
  expect(view.dom.querySelector("ul[data-node=toggle_list] > li")?.hasAttribute("data-folded")).toBe(true);
  expect(view.dom.querySelectorAll("[data-slot=toggle-button]")).toHaveLength(1);
  view.destroy();
});

test("a heading becomes a list item's paragraph in one step", () => {
  // a heading becomes a list item's paragraph: a dry run says so, and running it does it in one step
  const { view, run, doc } = (current = setup(basicSetup(), ({ doc, h2 }) => doc(h2("Plan"))));
  expect(list.toggleBullet(view.state)).toBe(true);
  expect(run(list.toggleBullet)).toBe(true);
  expect(doc()).toBe('doc(bullet_list(list_item(paragraph("Plan"))))');
});

describe("keys at a block's start", () => {
  // One schema's builders, as nodes of two schemas don't mix.
  const b = tagged(basicSetup());
  const { p, li } = b;
  const node = (name: string): Builder =>
    (b as unknown as Partial<Record<string, Builder>>)[name] ??
    ((): never => {
      throw new Error(`No ${name} in the schema`);
    })();

  test("Shift+Enter or ⌘Enter on a selected divider does nothing", () => {
    // Shift+Enter or ⌘Enter over a selected divider does nothing, as other stray keys don't
    const { view, press, doc } = page(({ doc, hr, p }) => doc(p("a"), hr(), p("b")));
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)));
    expect(press("Shift-Enter")).toBe(false);
    expect(press("Mod-Enter")).toBe(false);
    expect(doc()).toBe('doc(paragraph("a"), horizontal_rule, paragraph("b"))');
  });

  test("Enter at a to-do's start adds an empty one above", () => {
    // Enter at the start of a to-do puts an empty one above, and the to-do keeps its tick
    const { view, press, doc } = page(b.doc(node("checklist_item")({ checked: true }, "<a>task")));
    press("Enter");
    expect(doc()).toBe('doc(checklist_item, checklist_item("task"))');
    expect(view.state.doc.child(0).attrs.checked).toBe(false);
    expect(view.state.doc.child(1).attrs.checked).toBe(true);
    expect(view.state.selection.from).toBe(3);
  });

  test("Enter over a ticked to-do selection starts an unticked one", () => {
    // Enter over a selection in a ticked to-do starts the next one unticked, and one undo takes it back
    const { view, press, doc } = page(b.doc(node("checklist_item")({ checked: true }, "o<a>n<b>e")));
    const before = view.state.doc;
    press("Enter");
    expect(doc()).toBe('doc(checklist_item("o"), checklist_item("e"))');
    expect([view.state.doc.child(0).attrs.checked, view.state.doc.child(1).attrs.checked]).toEqual([true, false]);
    press("Mod-z");
    expect(view.state.doc.eq(before)).toBe(true);
  });

  test("Enter at a folded toggle heading's start adds a line above", () => {
    // Enter at the start of a folded toggle heading puts a line above it, leaving the heading and its fold
    const { view, run, press, doc } = page(b.doc(p("x"), node("toggle_heading")(node("heading")("<a>a"), p("body"))));
    run(folding.toggleAt(3));
    press("Enter");
    expect(doc()).toBe('doc(paragraph("x"), paragraph, toggle_heading(heading("a"), paragraph("body")))');
    expect(folding.isFolded(view.state, 5)).toBe(true);
    expect(view.state.selection.from).toBe(7);
  });

  test("Enter at a folded summary's start adds a toggle above", () => {
    // Enter at the start of a folded toggle's summary puts an empty toggle above, and the fold stays on its own
    const { view, run, press, doc } = page(b.doc(node("toggle_list")(li(p("<a>a"), p("body")))));
    run(folding.toggleAt(1));
    press("Enter");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph), list_item(paragraph("a"), paragraph("body"))))');
    expect(folding.isFolded(view.state, 1)).toBe(false);
    expect(folding.isFolded(view.state, 5)).toBe(true);
  });

  test("Enter on an empty middle body line adds a line", () => {
    // Enter on an empty line in a toggle's body, with lines after it, starts another line, keeping the toggle whole
    const { press, doc } = page(b.doc(node("toggle_list")(li(p("title"), p("<a>"), p("c")))));
    press("Enter");
    expect(doc()).toBe('doc(toggle_list(list_item(paragraph("title"), paragraph, paragraph, paragraph("c"))))');
  });

  test("`---` before text on a line stays text", () => {
    const { select, type, doc } = page(({ doc, p }) => doc(p("xyz")));
    select(1);
    type("---");
    expect(doc()).toBe('doc(paragraph("---xyz"))');
  });

  test("a web address typed after a line break becomes a link", () => {
    const { select, type, press, view } = page();
    select(1);
    type("a");
    press("Shift-Enter");
    type("https://example.com ");
    const end = view.state.selection.from - 1;
    expect(link.at(view.state, { from: end - 1, to: end })?.href).toBe("https://example.com");
  });
});
