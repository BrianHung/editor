import { pageSetup } from "./setup";
import { createState, Command, indent, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import { apply, type Builder, collabPeers, setup, tagged } from "@editor-components/test-utils";
import { TextSelection, type Transaction, NodeSelection } from "prosemirror-state";
import { describe, expect, test, afterEach } from "vitest";
import { list } from "../src/list";
import { collapsibleList } from "../src/collapsible-list";
import { folding } from "../src/folding";
import { liftAtLineStart } from "../src/utils/schema";
import { indentListItem, outdentListItem } from "../src/list/shared";
import { type Node, DOMParser, DOMSerializer } from "prosemirror-model";
import { blockActions } from "../src/block-actions";
import { outdentList } from "../src/list/flat";
import { callout } from "../src/callout";

const extension = pageSetup();
const builders = tagged<"toggle_list">(extension);
const { doc, p, h1, ul, ol, li, pre } = builders;
const toggles: Builder =
  builders.toggle_list ??
  (() => {
    throw new Error("No toggle_list in the schema");
  })();

describe("toggleBulletList", () => {
  test("wraps the lines the selection covers", () =>
    apply(extension, doc(p("o<a>ne"), p("tw<b>o")), list.toggleBullet, doc(ul(li(p("o<a>ne")), li(p("tw<b>o"))))));

  test("takes a heading in as a line of text", () => apply(extension, doc(h1("Ti<a>tle")), list.toggleBullet, doc(ul(li(p("Ti<a>tle"))))));

  test("lifts the line back out of the list it is in", () => apply(extension, doc(ul(li(p("o<a>ne")))), list.toggleBullet, doc(p("o<a>ne"))));

  test("makes a numbered list bulleted", () =>
    apply(extension, doc(ol(li(p("o<a>ne")), li(p("two")))), list.toggleBullet, doc(ul(li(p("o<a>ne")), li(p("two"))))));

  test("a numbered list made bulleted stays loose", () =>
    apply(extension, doc(ol({ tight: false }, li(p("o<a>ne")))), list.toggleBullet, doc(ul({ tight: false }, li(p("o<a>ne"))))));

  test("a lower line in an item gets its own nested list", () =>
    apply(extension, doc(ul(li(p("one"), p("t<a>wo")))), list.toggleBullet, doc(ul(li(p("one"), ul(li(p("t<a>wo"))))))));

  test("takes any line in as text: a code block's too", () => apply(extension, doc(pre("x<a>")), list.toggleBullet, doc(ul(li(p("x<a>"))))));
});

test("“1. ” in a loose bulleted list keeps it loose", () => {
  const { type, view, destroy } = setup(extension, doc(ul({ tight: false }, li(p("<a>")))));
  type("1. ");
  expect(view.state.doc.eq(doc(ol({ tight: false }, li(p()))))).toBe(true);
  destroy();
});

describe("list.toggleOrdered and toggleToggleList", () => {
  test("number the line", () => apply(extension, doc(p("o<a>ne")), list.toggleOrdered, doc(ol(li(p("o<a>ne"))))));

  test("make it a toggle", () => apply(extension, doc(p("o<a>ne")), collapsibleList.toggle, doc(toggles(li(p("o<a>ne"))))));
});

describe("continueList", () => {
  test("splits the item at the cursor", () => apply(extension, doc(ul(li(p("o<a>ne")))), list.continueItem, doc(ul(li(p("o")), li(p("<a>ne"))))));

  test("lifts an empty item out of the list", () => apply(extension, doc(ul(li(p("one")), li(p("<a>")))), list.continueItem, doc(ul(li(p("one"))), p("<a>"))));

  test("fails outside a list", () => apply(extension, doc(p("o<a>ne")), list.continueItem, null));
});

describe("continueOrLeaveList", () => {
  test("an empty nested item leaves every list it is in", () =>
    apply(extension, doc(ul(li(p("one"), ul(li(p("<a>")))))), list.continueOrExit, doc(ul(li(p("one"))), p("<a>"))));
});

describe("indentListItem and outdentListItem", () => {
  test("indent puts the item under the one before it", () =>
    apply(extension, doc(ul(li(p("one")), li(p("t<a>wo")))), indentListItem, doc(ul(li(p("one"), ul(li(p("t<a>wo"))))))));

  test("indent fails on a list's first item", () => apply(extension, doc(ul(li(p("o<a>ne")))), indentListItem, null));

  test("outdent takes it back out", () =>
    apply(extension, doc(ul(li(p("one"), ul(li(p("t<a>wo")))))), outdentListItem, doc(ul(li(p("one")), li(p("t<a>wo"))))));

  test("a bullet outdented from a toggle stays a bullet", () =>
    apply(
      extension,
      doc(toggles(li(p("tog"), ul(li(p("a")), li(p("<a>b")))), li(p("next")))),
      outdentListItem,
      doc(toggles(li(p("tog"), ul(li(p("a"))))), ul(li(p("<a>b"))), toggles(li(p("next")))),
    ));

  test("bullets outdented from a numbered item stay bullets", () =>
    apply(
      extension,
      doc(ol(li(p("one"), ul(li(p("<a>a")), li(p("b<b>")), li(p("c")))))),
      outdentListItem,
      doc(ol(li(p("one"))), ul(li(p("<a>a")), li(p("b<b>"), ul(li(p("c")))))),
    ));
});

test.each(["nested", "flat"] as const)("Shift+Tab on a top-level bullet leaves it a bullet, in %s lists", (lists) => {
  const ed = setup(pageSetup({ lists }), "<ul><li><p>a</p></li></ul>");
  ed.select(3);
  ed.press("Shift-Tab");
  expect(ed.view.state.doc.firstChild?.type.name).toBe(lists === "flat" ? "list" : "bullet_list");
  ed.destroy();
});

describe("folding.toggleAt", () => {
  test("folding moves a cursor in the body to the summary's end", () =>
    apply(extension, doc(toggles(li(p("Sum"), p("bo<a>dy")))), folding.toggleAt(1), doc(toggles(li(p("Sum<a>"), p("body"))))));

  test("fails where there is no toggle", () => apply(extension, doc(p("o<a>ne")), folding.toggleAt(0), null));
});

describe("Backspace at an item's start makes it text where it is", () => {
  const backspace = (start: ReturnType<typeof doc>) => {
    const { press, view, destroy } = setup(extension, start);
    press("Backspace");
    const after = view.state.doc;
    press("Mod-z");
    const undone = view.state.doc;
    destroy();
    return { after, undone };
  };

  test.each([
    ["a later item leaves the list, which splits around it", doc(ul(li(p("a")), li(p("<a>b")), li(p("c")))), doc(ul(li(p("a"))), p("b"), ul(li(p("c"))))],
    ["the first item leaves it", doc(ol(li(p("<a>a")), li(p("b")))), doc(p("a"), ol(li(p("b"))))],
    ["the only item leaves it", doc(ul(li(p("<a>a")))), doc(p("a"))],
    ["an item with lines under it takes them along", doc(ul(li(p("a")), li(p("<a>b"), p("c")))), doc(ul(li(p("a"))), p("b"), p("c"))],
    ["a nested item becomes a line of its parent", doc(ul(li(p("a"), ul(li(p("<a>b")))))), doc(ul(li(p("a"), p("b"))))],
  ])("%s, and one undo puts it back; it reads back from Markdown", (_name, start, made) => {
    const { after, undone } = backspace(start);
    expect(after.eq(made)).toBe(true);
    expect(undone.eq(start)).toBe(true);
    const markdown = markdownOf(createState(extension));
    expect(markdown.parse(markdown.serialize(after)).toString()).toBe(made.toString());
  });

  test("two peers' list and text edits both land", () => {
    // with two peers, one making an item text while the other types in another, both edits land
    const {
      peers: [a, b],
      sync,
    } = collabPeers(({ doc, li, p, ul }) => doc(ul(li(p("one")), li(p("two")))), { a: extension, b: extension });
    // The start of "two".
    a!.edit((state) => state.tr.setSelection(TextSelection.create(state.doc, 10)));
    a!.edit((state) => {
      let made: Transaction | undefined;
      liftAtLineStart(() => true)(state, (tr) => void (made = tr));
      if (!made) throw new Error("Nothing lifted");
      return made;
    });
    b!.edit((state) => state.tr.insertText("!", 6));
    sync();
    expect(a!.state.doc.toString()).toBe(b!.state.doc.toString());
    expect(a!.state.doc.toString()).toBe('doc(bullet_list(list_item(paragraph("one!"))), paragraph("two"))');
  });
});

describe("flat lists", () => {
  let current: ReturnType<typeof setup> | undefined;
  const page = (content?: Parameters<typeof setup>[1]) => (current = setup(pageSetup({ lists: "flat" }), content));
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

    test("in a heading, `> ` makes a toggle heading", () => {
      const { type, view } = page();
      type("## ");
      type("> Plan");
      expect(view.state.doc.firstChild?.type.name).toBe("toggle_heading");
      expect(outline(view.state.doc)).not.toContain("toggle(");
    });

    test("the everyday path: “- ”, Tab, Enter, Shift-Tab", () => {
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

    test("a marker typed at an item's start changes its kind", () => {
      // typing another marker at an item's start turns that item alone into its kind, children and all
      const { type, view, select } = page("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li><li><p>c</p></li></ul>");
      select(2);
      type("[] ");
      expect(outline(view.state.doc)).toBe('task("a" bullet("b")) bullet("c")');
    });
  });

  describe("flat list keys", () => {
    test("Backspace at a nested flat item's start steps it out", () => {
      // Backspace at a nested item's start makes it text under its parent, then outdents it, then joins it above
      const { press, view, select } = page("<ul><li><p>a</p><ul><li><p>b</p></li></ul></li></ul>");
      select(6); // the start of "b"
      press("Backspace");
      expect(outline(view.state.doc)).toBe('bullet("a" "b")');
      press("Backspace");
      expect(outline(view.state.doc)).toBe('bullet("a") "b"');
      press("Backspace");
      expect(outline(view.state.doc)).toBe('bullet("ab")');
    });

    test("Backspace at a nested item's start with items under it lifts before it joins", () => {
      // Backspace twice at a nested item's start, with an item under it, leaves its line text with the item under it, never joined above
      const { press, view, select } = page("<ul><li><p>a</p><ul><li><p>b</p><ul><li><p>c</p></li></ul></li></ul></li></ul>");
      select(6); // the start of "b"
      press("Backspace");
      expect(outline(view.state.doc)).toBe('bullet("a" "b" bullet("c"))');
      press("Backspace");
      expect(outline(view.state.doc)).toBe('bullet("a") plain("b" bullet("c"))');
    });

    test("Shift+Tab on a top item in a quote stays put", () => {
      const { press, view, select } = page("<blockquote><ul><li><p>a</p></li></ul></blockquote>");
      select(3);
      expect(press("Shift-Tab")).toBe(true);
      expect(outline(view.state.doc)).toBe('blockquote(bullet("a"))');
    });

    test("Backspace after a list joins the last item", () => {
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

    test("Shift-Tab in a code figure under an item never throws", () => {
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

    test("Shift-Tab on a body line leaves it a plain line", () => {
      // Shift-Tab on a line in an item's body leaves it the plain line it was, beside the item, the blocks after it under it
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

    test("a plain item whose last child leaves is its line again", () => {
      const { press, view, select } = page('<div data-list-kind="plain"><p>a</p><p>b</p></div>');
      expect(outline(view.state.doc)).toBe('plain("a" "b")');
      select(6); // in "b"
      press("Shift-Tab");
      expect(outline(view.state.doc)).toBe('"a" "b"');
    });

    test("a plain item is its blocks in Markdown and HTML", () => {
      const content = '<div data-list-kind="plain"><p>a</p><p>b</p></div><ul><li><p>c</p></li></ul>';
      const { view } = (current = setup(pageSetup({ lists: "flat" }), content));
      const markdown = markdownOf(view.state);
      expect(markdown.serialize(view.state.doc)).toBe("a\n\nb\n\n- c\n");
      const { dom } = view.serializeForClipboard(view.state.doc.slice(0, view.state.doc.content.size));
      const pasted = setup(pageSetup({ lists: "flat" }), dom.innerHTML);
      expect(outline(pasted.view.state.doc)).toBe('plain("a" "b") bullet("c")');
      pasted.destroy();
    });

    test("Shift-Tab on a top-level item leaves it in its list", () => {
      const { press, view, select } = page("<ul><li><p>a</p></li></ul>");
      select(3);
      expect(press("Shift-Tab")).toBe(true);
      expect(outline(view.state.doc)).toBe('bullet("a")');
    });

    test("⌘⇧↑ and ⌘⇧↓ move an item with its children", () => {
      const { press, view, select } = page("<ul><li><p>a</p><ul><li><p>b</p><ul><li><p>c</p></li></ul></li></ul></li><li><p>d</p></li></ul>");
      select(7); // in "b"
      press("Mod-Shift-ArrowUp");
      expect(outline(view.state.doc)).toBe('bullet("b" bullet("c")) bullet("a") bullet("d")');
      press("Mod-Shift-ArrowDown");
      expect(outline(view.state.doc)).toBe('bullet("a") bullet("b" bullet("c")) bullet("d")');
      expect(view.state.selection.$from.parent.textContent).toBe("b");
    });

    test("an item's only selected block doesn't move out", () => {
      // an item's only block, selected as a node, doesn't move out and leave the item empty
      const { view, run } = page("<ul><li><p>a</p></li><li><p>b</p></li></ul>");
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 1)));
      expect(view.state.selection.$from.parent.type.name).toBe("list");
      expect(run(blockActions.moveUp)).toBe(false);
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

    test("a toggle folds for its reader alone", () => {
      const { press, type, view, run } = page();
      type("> title");
      press("Enter");
      type("inside");
      const before = view.state.doc;
      expect(outline(before)).toBe('toggle("title" "inside")');
      run(folding.toggleAt(0));
      expect(folding.isFolded(view.state, 0)).toBe(true);
      expect(view.state.doc.eq(before)).toBe(true);
    });

    test("folds in one transaction apply in order", () => {
      // folds in one transaction apply in order: two of one toggle leave it open, one each folds both
      const { press, type, view, run } = page(({ doc, p }) => doc(p()));
      type("> one");
      press("Enter");
      type("inside");
      press("Enter");
      press("Shift-Tab");
      type("> two");
      press("Enter");
      type("inside");
      const second = view.state.doc.firstChild?.nodeSize ?? 0;
      expect(run(Command.sequence(folding.toggleAt(0), folding.toggleAt(0)))).toBe(true);
      expect(folding.isFolded(view.state, 0)).toBe(false);
      expect(run(Command.sequence(folding.toggleAt(0), folding.toggleAt(second)))).toBe(true);
      expect([folding.isFolded(view.state, 0), folding.isFolded(view.state, second)]).toEqual([true, true]);
    });
  });

  describe("flat lists in and out", () => {
    test("HTML from other editors: lists, checkboxes, toggles", () => {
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
      const { view } = (current = setup(pageSetup({ lists: "flat" })));
      const markdown = "- a\n  1. b\n  2. c\n  - d\n- [x] done\n  - under\n- [ ] todo\n\n1. next\n";
      const format = markdownOf(view.state);
      const doc = format.parse(markdown);
      expect(outline(doc)).toBe('bullet("a" ordered("b") ordered("c") bullet("d")) task[x]("done" bullet("under")) task("todo") ordered("next")');
      expect(format.serialize(doc)).toBe(markdown);
    });

    test("Markdown keeps restarted numbers and tight lists", () => {
      // Markdown keeps numbers that start again, and a tight list first in a quote writes no empty line
      const { view } = (current = setup(pageSetup({ lists: "flat" })));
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
      const { view } = (current = setup(pageSetup({ lists: "flat" })));
      const format = markdownOf(view.state);
      const { schema } = view.state;
      const doc = schema.node("doc", null, [
        schema.nodes.list!.createAndFill({ kind: "task" })!,
        schema.nodes.list!.createAndFill({ kind: "task", checked: true })!,
      ]);
      expect(format.parse(format.serialize(doc)).toString()).toBe(doc.toString());
    });

    test("Markdown writes a block after an item once", () => {
      // Markdown writes the block after an item once, of every kind, saved and read twice
      const { view } = (current = setup(pageSetup({ lists: "flat" })));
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

    test("copy and paste keeps numbers and restarted runs", () => {
      // copied and pasted back, a numbered item keeps its number, and a run that starts again stays apart
      const { view } = page();
      const { schema } = view.state;
      const item = (order: number | null, text: string) => schema.node("list", { kind: "ordered", order }, schema.node("paragraph", null, schema.text(text)));
      const doc = schema.node("doc", null, [item(6, "a"), item(null, "b"), item(1, "c")]);
      const { dom } = view.serializeForClipboard(doc.slice(0, doc.content.size));
      expect(dom.querySelectorAll("ol").length).toBe(2);
      const into = setup(pageSetup({ lists: "flat" }), dom.innerHTML);
      expect(into.view.state.doc.toJSON()).toEqual(doc.toJSON());
      into.destroy();
    });

    test("items copy out as plain lists and paste back the same", () => {
      // copied out, items are plain lists with checkboxes, their text the words, and paste back the same
      const { view } = page('<ul><li data-list-kind="task" data-list-checked><p>done</p><ul><li><p>under</p></li></ul></li></ul><ol><li><p>one</p></li></ol>');
      const { dom, text } = view.serializeForClipboard(view.state.doc.slice(0, view.state.doc.content.size));
      expect(dom.innerHTML).toContain('<li><input type="checkbox" checked=""><p>done</p><ul><li><p>under</p></li></ul></li>');
      expect(dom.innerHTML).toContain("<ol><li>");
      expect(text).toBe("done\n\nunder\n\none");
      const into = setup(pageSetup({ lists: "flat" }), dom.innerHTML);
      expect(outline(into.view.state.doc)).toBe(outline(view.state.doc));
      into.destroy();
    });
  });
});

describe("to-dos from Markdown", () => {
  // The flat list's to-do rule takes `[X] ` (GitHub writes it too); the to-do block's rule doesn't,
  // so the same keystrokes tick a to-do in one list model and leave text in the other.

  test("`[X] ` makes a ticked to-do", () => {
    const flatExtension = pageSetup({ lists: "flat" });
    const f = tagged(flatExtension);
    const flat = setup(flatExtension, f.doc(f.p("<a>")));
    flat.type("[X] ");
    expect(flat.doc()).toBe("doc(list(paragraph))");
    expect(flat.view.state.doc.firstChild?.attrs.checked).toBe(true);
    flat.destroy();

    const extension = pageSetup();
    const b = tagged(extension);
    const ed = setup(extension, b.doc(b.p("<a>")));
    ed.type("[X] ");
    expect(ed.doc()).toBe("doc(checklist_item)");
    expect(ed.view.state.doc.firstChild?.attrs.checked).toBe(true);
    ed.destroy();
  });
});

describe("outdenting", () => {
  // Shift+Tab out of a list of another kind splits the list around the item, as turn-into's
  // `changeLists` does, rather than rebuild it: a comment, a peer's cursor or a remembered range in the
  // items it didn't touch stays where it was.

  test("Shift+Tab out of a toggle keeps untouched positions", () => {
    const extension = pageSetup();
    const { doc, p, li, ul, toggle_list } = tagged<"toggle_list">(extension);
    // toggle_list 0 > list_item 1 > paragraph 2, "abc" 3..6; the nested "b" at 10.
    const ed = setup(extension, doc(toggle_list(li(p("abc"), ul(li(p("b<a>")))), li(p("c")))));
    let made: Transaction | undefined;
    expect(outdentListItem(ed.view.state, (tr) => (made = tr))).toBe(true);
    expect(made?.doc.toString()).toBe(
      'doc(toggle_list(list_item(paragraph("abc"))), bullet_list(list_item(paragraph("b"))), toggle_list(list_item(paragraph("c"))))',
    );
    // "b" in "abc", untouched, stays where it was.
    expect(made?.mapping.mapResult(4).deleted).toBe(false);
    expect(made?.mapping.map(4)).toBe(4);
    ed.destroy();
  });
});

describe("indenting a summary", () => {
  // Tab on an item's line takes the blocks under it along, open toggle or not, as nested lists
  // (`sinkListItem`) move an item whole and a page moves a block with its children.

  test("control: nested lists, Tab on a summary takes its body", () => {
    const extension = pageSetup();
    const { doc, p, li, toggle_list } = tagged<"toggle_list">(extension);
    const ed = setup(extension, doc(toggle_list(li(p("x")), li(p("tt<a>"), p("body")))));
    ed.run(indent);
    expect(ed.doc()).toBe('doc(toggle_list(list_item(paragraph("x"), toggle_list(list_item(paragraph("tt"), paragraph("body"))))))');
    ed.destroy();
  });

  test("flat lists, Tab on an open summary takes its body", () => {
    const extension = pageSetup({ lists: "flat" });
    const { doc, p, list } = tagged<"list">(extension);
    const ed = setup(extension, doc(list({ kind: "toggle" }, p("x")), list({ kind: "toggle" }, p("tt<a>"), p("body"))));
    ed.run(indent);
    expect(ed.doc()).toBe('doc(list(paragraph("x"), list(paragraph("tt"), paragraph("body"))))');
    ed.destroy();
  });
});

describe("numbered lists from 0", () => {
  test("a numbered list from 0 keeps its start through HTML", () => {
    const { schema } = createState(pageSetup());
    const list = schema.node("ordered_list", { order: 0 }, [schema.node("list_item", null, [schema.node("paragraph", null, [schema.text("a")])])]);
    const doc = schema.node("doc", null, [list]);
    const dom = document.createElement("div");
    dom.append(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
    expect(dom.innerHTML).toContain('start="0"');
    expect(DOMParser.fromSchema(schema).parse(dom).firstChild?.attrs.order).toBe(0);
  });
});

describe("to-dos in a callout", () => {
  // `backspaceToParagraph` (block-keys/index.ts:29) only turns a to-do or heading into text when it is
  // top-level or in a column. In a callout or quote the first Backspace joins it into the line above at
  // once, its kind lost, where on the page (and in Notion's callouts) it first becomes text.
  test.each([
    [
      "callout",
      `<aside data-node="callout"><div data-slot="callout-body"><p>a</p><div data-node="checklist_item" data-checked="false"><div data-slot="checklist-text">b</div></div></div></aside>`,
    ],
    ["quote", `<blockquote><p>a</p><div data-node="checklist_item" data-checked="false"><div data-slot="checklist-text">b</div></div></blockquote>`],
  ])("Backspace at a to-do's start in a %s makes it text", (_, html) => {
    const ed = setup(union(pageSetup(), callout()), html);
    let b = -1;
    ed.view.state.doc.descendants((n, pos) => {
      if (n.isText && n.text === "b") b = pos;
    });
    ed.view.dispatch(ed.view.state.tr.setSelection(TextSelection.create(ed.view.state.doc, b)));
    ed.press("Backspace");
    expect(ed.view.state.doc.firstChild?.toString()).toMatch(/paragraph\("a"\), paragraph\("b"\)/);
    ed.destroy();
  });
});
