import { sequence, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";
import { afterEach, describe, expect, test } from "vitest";
import { setup } from "@editor-components/test-utils";
import { defineBasicExtension } from "@editor-components/basic";
import { NodeSelection } from "prosemirror-state";
import { moveBlockUp } from "../src/block-actions";
import { outdentList } from "../src/flat-list/commands";
import { isFolded, toggleFoldAt } from "../src/toggle-list";
import { defineExtensionsMarkdown } from "../src/markdown";

let current: ReturnType<typeof setup> | undefined;
const page = (content?: string) => (current = setup(defineBasicExtension({ lists: "flat" }), content));
afterEach(() => current?.destroy());

/** The document as an outline: each list item by its kind (`task[x]` when ticked), its text, and what it holds. */
const outline = (node: Node): string => {
  const parts: string[] = [];
  node.forEach((child) => {
    if (child.type.name === "list") parts.push(`${child.attrs.kind}${child.attrs.checked ? "[x]" : ""}(${outline(child)})`);
    else if (child.isTextblock) parts.push(JSON.stringify(child.textContent));
    else parts.push(`${child.type.name}(${outline(child)})`);
  });
  return parts.join(" ");
};

describe("flat lists as you type", () => {
  test.each([
    ["- ", 'bullet("")'],
    ["1. ", 'ordered("")'],
    ["[] ", 'task("")'],
    ["[x] ", 'task[x]("")'],
    ["> ", 'toggle("")'],
  ])("%j makes an item", (typed, made) => {
    const { type, view } = page();
    type(typed);
    expect(outline(view.state.doc)).toBe(made);
  });

  test("in a heading, `> ` makes a toggle heading, as with nested lists", () => {
    const { type, view } = page();
    type("## ");
    type("> Plan");
    expect(view.state.doc.firstChild?.type.name).toBe("toggle_heading");
    expect(outline(view.state.doc)).not.toContain("toggle(");
  });

  test("the everyday path: “- ”, Tab, Enter on an empty item, Shift-Tab", () => {
    const { type, press, view } = page();
    type("- one");
    press("Enter");
    type("two");
    press("Tab");
    expect(outline(view.state.doc)).toBe('bullet("one" bullet("two"))');
    press("Enter");
    press("Enter");
    expect(outline(view.state.doc)).toBe('bullet("one" bullet("two")) bullet("")');
    type("three");
    press("Tab");
    press("Shift-Tab");
    expect(outline(view.state.doc)).toBe('bullet("one" bullet("two")) bullet("three")');
    press("Enter");
    press("Enter");
    expect(outline(view.state.doc)).toBe('bullet("one" bullet("two")) bullet("three") ""');
  });

  test("typing another marker at an item's start turns that item alone into its kind, children and all", () => {
    const { type, view, select } = page("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li><li><p>c</p></li></ul>");
    select(2);
    type("[] ");
    expect(outline(view.state.doc)).toBe('task("a" bullet("b")) bullet("c")');
  });
});

describe("flat list keys", () => {
  test("Backspace at a nested item's start makes it text under its parent, then outdents it, then joins it above", () => {
    const { press, view, select } = page("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>");
    select(6); // the start of "b"
    press("Backspace");
    expect(outline(view.state.doc)).toBe('bullet("a" "b")');
    press("Backspace");
    expect(outline(view.state.doc)).toBe('bullet("a") "b"');
    press("Backspace");
    expect(outline(view.state.doc)).toBe('bullet("ab")');
  });

  test("Shift+Tab on an item at the top of its lists in a quote leaves it where it is", () => {
    const { press, view, select } = page("<blockquote><ul><li><p>a</p></li></ul></blockquote>");
    select(3);
    expect(press("Shift-Tab")).toBe(true);
    expect(outline(view.state.doc)).toBe('blockquote(bullet("a"))');
  });

  test("Backspace on a paragraph after a list joins it to the last item", () => {
    const { press, view, select } = page("<ul><li><p>a</p></li></ul><p>b</p>");
    select(view.state.doc.content.size - 2);
    press("Backspace");
    expect(outline(view.state.doc)).toBe('bullet("ab")');
  });

  test("Tab and Shift-Tab move every selected item", () => {
    const { press, view, select } = page("<ul><li><p>a</p></li><li><p>b</p></li><li><p>c</p></li></ul>");
    select(7, 12); // from "b" into "c"
    press("Tab");
    expect(outline(view.state.doc)).toBe('bullet("a" bullet("b") bullet("c"))');
    press("Shift-Tab");
    expect(outline(view.state.doc)).toBe('bullet("a") bullet("b") bullet("c")');
  });

  test("Shift-Tab in a code figure under an item never throws, and answers as it runs", () => {
    for (const content of [
      "<blockquote><ul><li><p></p><figure><pre><code>c9</code></pre><figcaption></figcaption></figure></li></ul></blockquote>",
      "<ul><li><p>a</p><ul><li><p>b</p><figure><pre><code>c9</code></pre><figcaption>cap</figcaption></figure></li></ul></li></ul>",
    ]) {
      const { view, select } = page(content);
      let code = 0;
      view.state.doc.descendants((node, pos) => void (node.type.name === "code_block" && (code = pos + 2)));
      select(code);
      const before = view.state.doc;
      const answer = outdentList(view.state);
      expect(outdentList(view.state, view.dispatch)).toBe(answer);
      expect(view.state.doc.eq(before)).toBe(!answer);
    }
  });

  test("Shift-Tab on a line in an item's body leaves it the plain line it was, beside the item, the blocks after it under it", () => {
    const { press, view, select } = page(
      '<ul data-node="toggle_list"><li><p>t</p><p>a</p><pre><code>c</code></pre></li></ul><ul><li><p>b</p><p>d</p></li></ul>',
    );
    select(6); // in "a"
    press("Shift-Tab");
    expect(outline(view.state.doc)).toBe('toggle("t") plain("a" "c") bullet("b" "d")');
    expect(view.state.selection.$from.parent.textContent).toBe("a");
    // Enter at the end of its line starts the first block under it.
    press("End");
    press("Enter");
    expect(outline(view.state.doc)).toBe('toggle("t") plain("a" "" "c") bullet("b" "d")');
    // With nothing after it, the block comes out on its own.
    select(view.state.doc.content.size - 2); // in "d"
    press("Shift-Tab");
    expect(outline(view.state.doc)).toBe('toggle("t") plain("a" "" "c") bullet("b") "d"');
  });

  test("a plain item whose last block under it leaves is its line again", () => {
    const { press, view, select } = page('<div data-list-kind="plain"><p>a</p><p>b</p></div>');
    expect(outline(view.state.doc)).toBe('plain("a" "b")');
    select(6); // in "b"
    press("Shift-Tab");
    expect(outline(view.state.doc)).toBe('"a" "b"');
  });

  test("a plain item is its blocks in Markdown, and itself in the HTML it copies", () => {
    const content = '<div data-list-kind="plain"><p>a</p><p>b</p></div><ul><li><p>c</p></li></ul>';
    const { view } = (current = setup(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown()), content));
    const markdown = markdownOf(view.state);
    expect(markdown.serialize(view.state.doc)).toBe("a\n\nb\n\n- c\n");
    const { dom } = view.serializeForClipboard(view.state.doc.slice(0, view.state.doc.content.size));
    const pasted = setup(defineBasicExtension({ lists: "flat" }), dom.innerHTML);
    expect(outline(pasted.view.state.doc)).toBe('plain("a" "b") bullet("c")');
    pasted.destroy();
  });

  test("Shift-Tab on a top-level item leaves it in its list", () => {
    const { press, view, select } = page("<ul><li><p>a</p></li></ul>");
    select(3);
    expect(press("Shift-Tab")).toBe(true);
    expect(outline(view.state.doc)).toBe('bullet("a")');
  });

  test("⌘⇧↑ and ⌘⇧↓ move an item with what is under it, out of its parent at the edge", () => {
    const { press, view, select } = page("<ul><li><p>a</p><ul><li><p>b</p><ul><li><p>c</p></li></ul></li></ul></li><li><p>d</p></li></ul>");
    select(7); // in "b"
    press("Mod-Shift-ArrowUp");
    expect(outline(view.state.doc)).toBe('bullet("b" bullet("c")) bullet("a") bullet("d")');
    press("Mod-Shift-ArrowDown");
    expect(outline(view.state.doc)).toBe('bullet("a") bullet("b" bullet("c")) bullet("d")');
    expect(view.state.selection.$from.parent.textContent).toBe("b");
  });

  test("an item's only block, selected as a node, doesn't move out and leave the item empty", () => {
    const { view, run } = page("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 1)));
    expect(view.state.selection.$from.parent.type.name).toBe("list");
    expect(run(moveBlockUp)).toBe(false);
    expect(outline(view.state.doc)).toBe('bullet("a") bullet("b")');
  });

  test("⌘Enter ticks a to-do; Enter continues it unticked", () => {
    const { type, press, view } = page();
    type("[] one");
    press("Mod-Enter");
    press("Enter");
    type("two");
    expect(outline(view.state.doc)).toBe('task[x]("one") task("two")');
  });

  test("a toggle folds for its reader alone, leaving the document as it was", () => {
    const { press, type, view, run } = page();
    type("> title");
    press("Enter");
    type("inside");
    const before = view.state.doc;
    expect(outline(before)).toBe('toggle("title" "inside")');
    run(toggleFoldAt(0));
    expect(isFolded(view.state, 0)).toBe(true);
    expect(view.state.doc.eq(before)).toBe(true);
  });

  test("folds in one transaction apply in order: two of one toggle leave it open, one each folds both", () => {
    const { press, type, view, run } = page("<p></p>");
    type("> one");
    press("Enter");
    type("inside");
    press("Enter");
    press("Shift-Tab");
    type("> two");
    press("Enter");
    type("inside");
    const second = view.state.doc.firstChild?.nodeSize ?? 0;
    expect(run(sequence(toggleFoldAt(0), toggleFoldAt(0)))).toBe(true);
    expect(isFolded(view.state, 0)).toBe(false);
    expect(run(sequence(toggleFoldAt(0), toggleFoldAt(second)))).toBe(true);
    expect([isFolded(view.state, 0), isFolded(view.state, second)]).toEqual([true, true]);
  });
});

describe("flat lists in and out", () => {
  test("HTML from other editors: nested lists, checkbox items and toggles", () => {
    const { view } = page(
      '<ul><li><p>a</p><ol><li><p>b</p></li></ol></li></ul><ul data-slot="checklist-list"><li><input type="checkbox" checked><p>done</p></li></ul><ul data-node="toggle_list"><li><p>t</p></li></ul>',
    );
    expect(outline(view.state.doc)).toBe('bullet("a" ordered("b")) task[x]("done") toggle("t")');
  });

  test.each([
    ["Notion", "<ul><li><p>[ ]  t1</p><ul><li>[x]  t2</li></ul></li></ul><!-- notionvc: 1 -->"],
    [
      "Linear",
      '<ul data-type="todo_list"><li data-type="todo_item" data-done="false"><span></span><div><p>t1</p><ul data-type="todo_list"><li data-type="todo_item" data-done="true"><span></span><div><p>t2</p></div></li></ul></div></li></ul>',
    ],
  ])("to-dos pasted from %s keep their nesting", (_, html) => {
    const { view, select } = page();
    select(1);
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
    });
    view.dom.dispatchEvent(event);
    expect(outline(view.state.doc)).toBe('task("t1" task[x]("t2"))');
  });

  test("Markdown round-trips each kind and its nesting", () => {
    const { view } = (current = setup(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown())));
    const markdown = "- a\n  1. b\n  2. c\n  - d\n- [x] done\n  - under\n- [ ] todo\n\n1. next\n";
    const format = markdownOf(view.state);
    const doc = format.parse(markdown);
    expect(outline(doc)).toBe('bullet("a" ordered("b") ordered("c") bullet("d")) task[x]("done" bullet("under")) task("todo") ordered("next")');
    expect(format.serialize(doc)).toBe(markdown);
  });

  test("Markdown keeps numbers that start again, and a tight list first in a quote writes no empty line", () => {
    const { view } = (current = setup(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown())));
    const format = markdownOf(view.state);
    const { schema } = view.state;
    const item = (order: number | null, text: string) => schema.node("list", { kind: "ordered", order }, schema.node("paragraph", null, schema.text(text)));
    const doc = schema.node("doc", null, [item(3, "a"), item(null, "b"), item(1, "c"), item(null, "d"), item(5, "e")]);
    expect(format.serialize(doc)).toBe("3. a\n4. b\n\n1) c\n2) d\n\n5. e\n");
    expect(format.parse(format.serialize(doc)).eq(doc)).toBe(true);
    const zero = schema.node("doc", null, [item(0, "a"), item(null, "b")]);
    expect(format.parse(format.serialize(zero)).eq(zero)).toBe(true);
    expect(format.serialize(format.parse("> 3. a\n> 4. b\n"))).toBe("> 3. a\n> 4. b\n");
  });

  test("Markdown round-trips an empty to-do, ticked or not", () => {
    const { view } = (current = setup(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown())));
    const format = markdownOf(view.state);
    const { schema } = view.state;
    const doc = schema.node("doc", null, [
      schema.nodes.list!.createAndFill({ kind: "task" })!,
      schema.nodes.list!.createAndFill({ kind: "task", checked: true })!,
    ]);
    expect(format.parse(format.serialize(doc)).toString()).toBe(doc.toString());
  });

  test("Markdown writes the block after an item once, of every kind, saved and read twice", () => {
    const { view } = (current = setup(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown())));
    const format = markdownOf(view.state);
    const { schema } = view.state;
    const text = (s: string) => schema.node("paragraph", null, schema.text(s));
    const after = [
      text("b"),
      schema.node("heading", { level: 2 }, schema.text("b")),
      schema.node("blockquote", null, text("b")),
      schema.node("horizontal_rule"),
    ];
    for (const kind of ["bullet", "task", "ordered", "toggle"])
      for (const block of after) {
        const doc = schema.node("doc", null, [schema.node("list", { kind }, text("a")), block]);
        const once = format.parse(format.serialize(doc));
        expect(once.toString()).toBe(doc.toString());
        expect(format.parse(format.serialize(once)).toString()).toBe(doc.toString());
      }
  });

  test("copied and pasted back, a numbered item keeps its number, and a run that starts again stays apart", () => {
    const { view } = page();
    const { schema } = view.state;
    const item = (order: number | null, text: string) => schema.node("list", { kind: "ordered", order }, schema.node("paragraph", null, schema.text(text)));
    const doc = schema.node("doc", null, [item(6, "a"), item(null, "b"), item(1, "c")]);
    const { dom } = view.serializeForClipboard(doc.slice(0, doc.content.size));
    expect(dom.querySelectorAll("ol").length).toBe(2);
    const into = setup(defineBasicExtension({ lists: "flat" }), dom.innerHTML);
    expect(into.view.state.doc.toJSON()).toEqual(doc.toJSON());
    into.destroy();
  });

  test("copied out, items are plain lists with checkboxes, their text the words, and paste back the same", () => {
    const { view } = page('<ul><li data-list-kind="task" data-list-checked><p>done</p><ul><li><p>under</p></li></ul></li></ul><ol><li><p>one</p></li></ol>');
    const { dom, text } = view.serializeForClipboard(view.state.doc.slice(0, view.state.doc.content.size));
    expect(dom.innerHTML).toContain('<li><input type="checkbox" checked=""><p>done</p><ul><li><p>under</p></li></ul></li>');
    expect(dom.innerHTML).toContain("<ol><li>");
    expect(text).toBe("done\n\nunder\n\none");
    const into = setup(defineBasicExtension({ lists: "flat" }), dom.innerHTML);
    expect(outline(into.view.state.doc)).toBe(outline(view.state.doc));
    into.destroy();
  });
});
