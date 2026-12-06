import { createState, getHTML, isMarkActive, parseContent, union } from "@editor-components/core";
import { undoInputRule } from "prosemirror-inputrules";
import { Slice } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { afterEach, describe, expect, test } from "vitest";
import {
  defineBasicExtension,
  defineFocusMode,
  toggleFocusMode,
  defineTrailingNode,
  defineBlockquote,
  defineTypography,
  toggleBlockquote,
  toggleOrderedList,
  defineDoc,
  defineHistory,
  defineParagraph,
  definePlaceholder,
  isSafeHref,
  linkAt,
  linkEditorOpen,
  normalizeHref,
  removeLink,
  updateLink,
  defineText,
  setLink,
  setToggleHeading,
  splitListItem,
  unsetLink,
} from "../src";
import { setup } from "@editor-components/test-utils";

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
      ]),
    );
    expect(Object.keys(view.state.schema.marks)).toEqual([
      "strong",
      "em",
      "underline",
      "strike",
      "code",
      "subscript",
      "superscript",
      "text_color",
      "highlight",
      "link",
    ]);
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

  test('with `quote: ">"`, `> ` makes a quote and no toggle list', () => {
    current = setup(defineBasicExtension({ quote: ">" }));
    current.type("> ");
    expect(current.doc()).toBe("doc(blockquote(paragraph))");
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

  test("**…** over a line break or an existing mark keeps both", () => {
    const { view, type, doc } = page("<p>**a<br>b <em>c</em>*</p>");
    view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
    type("*");
    expect(doc()).toBe('doc(paragraph(strong("a"), strong(hard_break), strong("b "), strong(em("c"))))');
  });

  test("typography rules leave inline code alone", () => {
    const { view, type, doc } = (current = setup(union(defineBasicExtension(), defineTypography()), "<p><code>a-</code></p>"));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
    type(">");
    expect(doc()).toBe('doc(paragraph(code("a->")))');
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

  test("headings keep levels 4 to 6 from HTML, past the three offered by #s and keys", () => {
    const { view } = page("<h4>a</h4><h6>b</h6>");
    expect([view.state.doc.child(0).attrs.level, view.state.doc.child(1).attrs.level]).toEqual([4, 6]);
    expect(getHTML(view.state.doc)).toBe("<h4>a</h4><h6>b</h6>");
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

  test("Backspace at the start of a to-do makes it text before it joins", () => {
    const { type, press, doc, select } = page();
    type("above");
    press("Enter");
    type("[] task");
    select(8); // the to-do's start
    press("Backspace");
    expect(doc()).toBe('doc(paragraph("above"), paragraph("task"))');
  });

  test("Backspace at the start of a heading joins it to the block above at once", () => {
    const { press, doc, select } = page("<p>above</p><h2>Title</h2>");
    select(8);
    press("Backspace");
    expect(doc()).toBe('doc(paragraph("aboveTitle"))');
  });

  test("Enter on an empty list item leaves the list, and so does the list's own split command", () => {
    const { run, select, doc } = page("<ul><li><p>a</p></li><li><p></p></li></ul>");
    select(8);
    expect(run(splitListItem())).toBe(true);
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a"))), paragraph)');
  });

  test("with keepFirstHeading, Backspace at the start of the first block's heading leaves it a heading", () => {
    const { press, doc, select } = (current = setup(defineBasicExtension({ blockKeys: { keepFirstHeading: true } }), "<h2>Title</h2>"));
    select(1);
    press("Backspace");
    expect(doc()).toBe('doc(heading("Title"))');
  });

  test('splitListItem({ leave: "list" }) takes an empty nested item out of every list at once', () => {
    const { run, select, doc } = page("<ul><li><p>a</p><ul><li><p>b</p></li><li><p></p></li></ul></li></ul>");
    select(13);
    expect(run(splitListItem({ leave: "list" }))).toBe(true);
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a"), bullet_list(list_item(paragraph("b"))))), paragraph)');
  });

  test("with tabNests, Tab moves a paragraph under the list above, and does nothing under a paragraph", () => {
    const { press, doc, select } = (current = setup(
      defineBasicExtension({ blockKeys: { tabNests: true } }),
      "<p>c</p><p>d</p><ul><li><p>a</p></li></ul><p>b</p>",
    ));
    select(5);
    press("Tab");
    expect(doc()).toBe('doc(paragraph("c"), paragraph("d"), bullet_list(list_item(paragraph("a"))), paragraph("b"))');
    select(14);
    press("Tab");
    expect(doc()).toBe('doc(paragraph("c"), paragraph("d"), bullet_list(list_item(paragraph("a"), paragraph("b"))))');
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

  test("linkAt finds the whole link from a cursor or a selection inside it; update and remove act on all of it, in one undo step", () => {
    const { view, run, select, press, doc } = page('<p>read the <a href="https://a.com">guide</a> now</p>');
    const href = () => view.dom.querySelector("a")?.getAttribute("href");
    select(12);
    expect(linkAt(view.state)).toEqual({ from: 10, to: 15, href: "https://a.com" });
    select(11, 13);
    expect(linkAt(view.state)).toEqual({ from: 10, to: 15, href: "https://a.com" });
    select(8, 13);
    expect(linkAt(view.state)).toBe(null);
    select(12);
    expect(run(updateLink("https://b.com"))).toBe(true);
    expect(href()).toBe("https://b.com");
    expect(linkAt(view.state)).toEqual({ from: 10, to: 15, href: "https://b.com" });
    press("Mod-z");
    expect(href()).toBe("https://a.com");
    expect(run(removeLink())).toBe(true);
    expect(doc()).toBe('doc(paragraph("read the guide now"))');
    press("Mod-z");
    expect(doc()).toBe('doc(paragraph("read the ", link("guide"), " now"))');
    // With no link there, updateLink links the selection.
    select(16, 19);
    expect(run(updateLink("javascript:alert(1)"))).toBe(false);
    expect(run(updateLink("https://c.com"))).toBe(true);
    expect(doc()).toBe('doc(paragraph("read the ", link("guide"), " ", link("now")))');
  });

  test("⌘K opens the link editor for a selection or a link, not a bare cursor; moving the selection closes it", () => {
    const { view, press, select, run } = page('<p>read the <a href="https://a.com">guide</a> now</p>');
    select(3);
    expect(press("Mod-k")).toBe(false);
    expect(linkEditorOpen(view.state)).toBe(false);
    select(1, 5);
    expect(press("Mod-k")).toBe(true);
    expect(linkEditorOpen(view.state)).toBe(true);
    expect(linkAt(view.state)).toBe(null);
    select(12);
    expect(linkEditorOpen(view.state)).toBe(false);
    press("Mod-k");
    expect(linkEditorOpen(view.state)).toBe(true);
    expect(linkAt(view.state)?.href).toBe("https://a.com");
    run(updateLink("https://b.com"));
    expect(linkEditorOpen(view.state)).toBe(false);
  });

  test("normalizeHref adds https:// to bare domains and mailto: to addresses, and rejects script links", () => {
    expect(normalizeHref(" example.com/docs ")).toBe("https://example.com/docs");
    expect(normalizeHref("localhost:3000")).toBe("https://localhost:3000");
    expect(normalizeHref("ada@example.com")).toBe("mailto:ada@example.com");
    expect(normalizeHref("http://example.com")).toBe("http://example.com");
    expect(normalizeHref("/docs#top")).toBe("/docs#top");
    for (const bad of ["javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,x", "two words", "", "guide"]) expect(normalizeHref(bad)).toBe(null);
  });
});

describe("hardening", () => {
  test("Markdown marks are just text inside inline code", () => {
    const { type, select, doc } = page("<p><code>ab</code></p>");
    select(2);
    type("**x**");
    expect(doc()).toBe('doc(paragraph(code("a**x**b")))');
  });

  test("`---` as a list item's first line stays text: a divider can't stand there", () => {
    const { type, doc } = page();
    type("- ---");
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("---"))))');
  });

  test("links keep web, mail and relative hrefs, and drop script ones, pasted or set", () => {
    const { view, run, select, doc } = page('<p><a href="javascript:alert(1)">x</a> <a href="/docs">y</a></p>');
    expect(doc()).toBe('doc(paragraph("x ", link("y")))');
    select(1, 2);
    expect(run(setLink("javascript:alert(1)"))).toBe(false);
    expect(run(setLink("https://example.com"))).toBe(true);
    expect(view.dom.querySelector("a")?.getAttribute("href")).toBe("https://example.com");
  });

  test("a script link can't hide its scheme behind characters browsers drop", () => {
    for (const sneaky of ["java\tscript:alert(1)", "java\nscript:alert(1)", " \u0001javascript:alert(1)"]) expect(isSafeHref(sneaky)).toBe(false);
    expect(isSafeHref("/docs")).toBe(true);
    expect(page('<p><a href="java&#9;script:alert(1)">x</a></p>').doc()).toBe('doc(paragraph("x"))');
  });

  test("Tab over selected lines of code indents each, and Shift+Tab takes one indent off each", () => {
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

  test("no link in code: setLink refuses, and a URL pasted over code text is pasted as text", () => {
    const { view, run, select } = page("<p><code>abc</code></p><pre><code>xyz</code></pre>");
    select(1, 4);
    expect(run(setLink("https://example.com"))).toBe(false);
    select(6, 9);
    expect(run(setLink("https://example.com"))).toBe(false);
    const paste = new Event("paste") as ClipboardEvent;
    Object.defineProperty(paste, "clipboardData", { value: { getData: () => "https://example.com" } });
    expect(view.someProp("handlePaste", (f) => f(view, paste, Slice.empty))).toBeFalsy();
  });

  test("toggle lists: each arrow says whether its toggle is open, and ⌘Enter in a summary folds it", () => {
    const { view, type, press } = page();
    type("> summary");
    const li = () => view.dom.querySelector("ul[data-toggle-list] > li")!;
    const arrow = () => li().querySelector("[data-toggle-button]")!;
    expect(arrow().getAttribute("aria-expanded")).toBe("true");
    expect(press("Mod-Enter")).toBe(true);
    expect(arrow().getAttribute("aria-expanded")).toBe("false");
    expect(li().hasAttribute("data-folded")).toBe(true);
    press("Mod-Enter");
    expect(arrow().getAttribute("aria-expanded")).toBe("true");
  });

  test("toggle headings: `> ` on a heading, Enter goes inside, and folded, Enter starts the text after it", () => {
    const { view, type, press, doc } = page();
    type("## ");
    type("> Plan");
    expect(doc()).toBe('doc(toggle_heading(heading("Plan")))');
    expect(view.dom.querySelector("[data-toggle-placeholder]")).not.toBeNull();
    press("Enter");
    type("step");
    expect(doc()).toBe('doc(toggle_heading(heading("Plan"), paragraph("step")))');
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6)));
    press("Mod-Enter");
    expect(view.dom.querySelector("[data-toggle-button]")!.getAttribute("aria-expanded")).toBe("false");
    press("Enter");
    type("after");
    expect(doc()).toBe('doc(toggle_heading(heading("Plan"), paragraph("step")), paragraph("after"))');
  });

  test("a heading turned into a toggle heading takes its section in; Backspace at its start lets it out", () => {
    const { run, select, press, doc } = page("<h2>A</h2><p>a</p><h3>B</h3><h2>C</h2>");
    select(1);
    expect(run(setToggleHeading({ level: 2 }))).toBe(true);
    expect(doc()).toBe('doc(toggle_heading(heading("A"), paragraph("a"), heading("B")), heading("C"))');
    select(2);
    expect(press("Backspace")).toBe(true);
    expect(doc()).toBe('doc(heading("A"), paragraph("a"), heading("B"), heading("C"))');
  });

  test("extensions with keyed plugins can be given twice: the first is kept", () => {
    const twice = union(defineBasicExtension(), defineTrailingNode(), defineTrailingNode({ node: "heading" }));
    const { view, doc } = (current = setup(twice, "<p>a</p>"));
    view.dispatch(view.state.tr.insert(view.state.doc.content.size, view.state.schema.nodes.horizontal_rule!.create()));
    expect(doc()).toBe('doc(paragraph("a"), horizontal_rule, paragraph)');
  });

  test("the trailing paragraph is part of the edit that needed it: undo takes both back, redo brings both", () => {
    const { view, press, doc } = (current = setup(union(defineBasicExtension(), defineTrailingNode()), "<p>a</p>"));
    view.dispatch(view.state.tr.insert(view.state.doc.content.size, view.state.schema.nodes.horizontal_rule!.create()));
    expect(doc()).toBe('doc(paragraph("a"), horizontal_rule, paragraph)');
    press("Mod-z");
    expect(doc()).toBe('doc(paragraph("a"))');
    press("Mod-Shift-z");
    expect(doc()).toBe('doc(paragraph("a"), horizontal_rule, paragraph)');
  });

  test("a later extension's options override the basic set's, rather than clash (one history plugin)", () => {
    const { type, press, doc } = (current = setup(union(defineHistory({ newGroupDelay: 0 }), defineBasicExtension())));
    type("a");
    press("Mod-z");
    expect(doc()).toBe("doc(paragraph)");
  });
});

describe("lists and quotes", () => {
  test("a toggle list survives HTML", () => {
    const { type, view } = page();
    type("> a");
    const back = parseContent(view.state.schema, getHTML(view.state.doc));
    expect(back.toString()).toBe(view.state.doc.toString());
  });

  test("the numbered-list command turns a bulleted list into one", () => {
    const { run, select, doc } = page("<ul><li><p>a</p></li></ul>");
    select(3);
    expect(run(toggleOrderedList())).toBe(true);
    expect(doc()).toBe('doc(ordered_list(list_item(paragraph("a"))))');
  });

  test("toggling the quote off in a list inside a quote removes the quote, not the list", () => {
    const { run, select, doc } = page("<blockquote><ul><li><p>a</p></li></ul></blockquote>");
    select(4);
    run(toggleBlockquote());
    expect(doc()).toBe('doc(bullet_list(list_item(paragraph("a"))))');
  });
});

describe("blockquote", () => {
  test("`> ` is a quote where there are no toggles (as in Markdown)", () => {
    const { type, doc } = (current = setup(union(defineDoc(), defineText(), defineParagraph(), defineBlockquote())));
    type("> ");
    expect(doc()).toBe("doc(blockquote(paragraph))");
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
  test("a list's start that isn't a number starts at 1", () => {
    const state = createState(defineBasicExtension(), { content: '<ol start="x"><li><p>a</p></li></ol>' });
    expect(state.doc.child(0).attrs.order).toBe(1);
  });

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
    expect(state.doc.child(4).attrs.language).toBe("typescript");
  });
});

describe("focus mode", () => {
  test("marks the block with the cursor while it's on, and nothing while it's off", () => {
    const s = setup(union(defineBasicExtension(), defineFocusMode()), "<p>one</p><p>two</p>");
    const focused = () => [...s.view.dom.querySelectorAll("[data-focused]")].map((el) => el.textContent);
    s.select(7);
    expect(focused()).toEqual([]);
    s.run(toggleFocusMode());
    expect(s.view.dom.hasAttribute("data-focus-mode")).toBe(true);
    expect(focused()).toEqual(["two"]);
    s.select(2);
    expect(focused()).toEqual(["one"]);
    s.run(toggleFocusMode(false));
    expect(focused()).toEqual([]);
    s.destroy();
  });
});
