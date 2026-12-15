import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import { apply, type Builder, collabPeers, setup, tagged } from "@editor-components/test-utils";
import { TextSelection, type Transaction } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { continueList, continueOrLeaveList, toggleBulletList, toggleOrderedList } from "../src/list";
import { defineExtensionsMarkdown } from "../src/markdown";
import { toggleFoldAt, toggleToggleList } from "../src/toggle-list";
import { liftAtLineStart } from "../src/utils/lift";
import { indentListItem, outdentListItem } from "../src/utils/list";

const extension = defineBasicExtension();
const builders = tagged(extension);
const { doc, p, h1, ul, ol, li, pre } = builders;
const toggles: Builder =
  builders.toggle_list ??
  (() => {
    throw new Error("No toggle_list in the schema");
  })();

describe("toggleBulletList", () => {
  test("wraps the lines the selection covers", () =>
    apply(extension, doc(p("o<a>ne"), p("tw<b>o")), toggleBulletList, doc(ul(li(p("o<a>ne")), li(p("tw<b>o"))))));

  test("takes a heading in as a line of text", () => apply(extension, doc(h1("Ti<a>tle")), toggleBulletList, doc(ul(li(p("Ti<a>tle"))))));

  test("lifts the line back out of the list it is in", () => apply(extension, doc(ul(li(p("o<a>ne")))), toggleBulletList, doc(p("o<a>ne"))));

  test("makes a numbered list bulleted", () =>
    apply(extension, doc(ol(li(p("o<a>ne")), li(p("two")))), toggleBulletList, doc(ul(li(p("o<a>ne")), li(p("two"))))));

  test("a numbered list made bulleted stays loose", () =>
    apply(extension, doc(ol({ tight: false }, li(p("o<a>ne")))), toggleBulletList, doc(ul({ tight: false }, li(p("o<a>ne"))))));

  test("a line further down an item gets a list of its own, under the item", () =>
    apply(extension, doc(ul(li(p("one"), p("t<a>wo")))), toggleBulletList, doc(ul(li(p("one"), ul(li(p("t<a>wo"))))))));

  test("takes any line in as text: a code block's too", () => apply(extension, doc(pre("x<a>")), toggleBulletList, doc(ul(li(p("x<a>"))))));
});

test("“1. ” typed in a loose bulleted list numbers it and keeps it loose", () => {
  const { type, view, destroy } = setup(extension, doc(ul({ tight: false }, li(p("<a>")))));
  type("1. ");
  expect(view.state.doc.eq(doc(ol({ tight: false }, li(p()))))).toBe(true);
  destroy();
});

describe("toggleOrderedList and toggleToggleList", () => {
  test("number the line", () => apply(extension, doc(p("o<a>ne")), toggleOrderedList, doc(ol(li(p("o<a>ne"))))));

  test("make it a toggle", () => apply(extension, doc(p("o<a>ne")), toggleToggleList, doc(toggles(li(p("o<a>ne"))))));
});

describe("continueList", () => {
  test("splits the item at the cursor", () => apply(extension, doc(ul(li(p("o<a>ne")))), continueList, doc(ul(li(p("o")), li(p("<a>ne"))))));

  test("lifts an empty item out of the list", () => apply(extension, doc(ul(li(p("one")), li(p("<a>")))), continueList, doc(ul(li(p("one"))), p("<a>"))));

  test("fails outside a list", () => apply(extension, doc(p("o<a>ne")), continueList, null));
});

describe("continueOrLeaveList", () => {
  test("an empty nested item leaves every list it is in", () =>
    apply(extension, doc(ul(li(p("one"), ul(li(p("<a>")))))), continueOrLeaveList, doc(ul(li(p("one"))), p("<a>"))));
});

describe("indentListItem and outdentListItem, indent and outdent in a list", () => {
  test("indent puts the item under the one before it", () =>
    apply(extension, doc(ul(li(p("one")), li(p("t<a>wo")))), indentListItem, doc(ul(li(p("one"), ul(li(p("t<a>wo"))))))));

  test("indent fails on a list's first item", () => apply(extension, doc(ul(li(p("o<a>ne")))), indentListItem, null));

  test("outdent takes it back out", () =>
    apply(extension, doc(ul(li(p("one"), ul(li(p("t<a>wo")))))), outdentListItem, doc(ul(li(p("one")), li(p("t<a>wo"))))));

  test("a bullet outdented out of a toggle stays a bullet, after the toggle", () =>
    apply(
      extension,
      doc(toggles(li(p("tog"), ul(li(p("a")), li(p("<a>b")))), li(p("next")))),
      outdentListItem,
      doc(toggles(li(p("tog"), ul(li(p("a"))))), ul(li(p("<a>b"))), toggles(li(p("next")))),
    ));

  test("bullets outdented out of a numbered item keep their bullets and the items under them", () =>
    apply(
      extension,
      doc(ol(li(p("one"), ul(li(p("<a>a")), li(p("b<b>")), li(p("c")))))),
      outdentListItem,
      doc(ol(li(p("one"))), ul(li(p("<a>a")), li(p("b<b>"), ul(li(p("c")))))),
    ));
});

describe("toggleFoldAt", () => {
  test("folding moves a cursor in the body to the summary's end", () =>
    apply(extension, doc(toggles(li(p("Sum"), p("bo<a>dy")))), toggleFoldAt(1), doc(toggles(li(p("Sum<a>"), p("body"))))));

  test("fails where there is no toggle", () => apply(extension, doc(p("o<a>ne")), toggleFoldAt(0), null));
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
    const markdown = markdownOf(createState(union(extension, defineExtensionsMarkdown())));
    expect(markdown.parse(markdown.serialize(after)).toString()).toBe(made.toString());
  });

  test("with two peers, one making an item text while the other types in another, both edits land", () => {
    const {
      peers: [a, b],
      sync,
    } = collabPeers("<ul><li><p>one</p></li><li><p>two</p></li></ul>", { a: extension, b: extension });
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
