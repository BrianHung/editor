import { defineBasicExtension } from "@editor-components/basic";
import { apply, type Builder, setup, tagged } from "@editor-components/test-utils";
import { describe, expect, test } from "vitest";
import { continueList, continueOrLeaveList, indentListItem, outdentListItem, toggleBulletList, toggleOrderedList } from "../src/list";
import { toggleFold, toggleToggleList } from "../src/toggle-list";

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

describe("indentListItem and outdentListItem", () => {
  test("indent puts the item under the one before it", () =>
    apply(extension, doc(ul(li(p("one")), li(p("t<a>wo")))), indentListItem, doc(ul(li(p("one"), ul(li(p("t<a>wo"))))))));

  test("indent fails on a list's first item", () => apply(extension, doc(ul(li(p("o<a>ne")))), indentListItem, null));

  test("outdent takes it back out", () =>
    apply(extension, doc(ul(li(p("one"), ul(li(p("t<a>wo")))))), outdentListItem, doc(ul(li(p("one")), li(p("t<a>wo"))))));
});

describe("toggleFold", () => {
  test("folding moves a cursor in the body to the summary's end", () =>
    apply(extension, doc(toggles(li(p("Sum"), p("bo<a>dy")))), toggleFold(1), doc(toggles(li(p("Sum<a>"), p("body"))))));

  test("fails where there is no toggle", () => apply(extension, doc(p("o<a>ne")), toggleFold(0), null));
});
