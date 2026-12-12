import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { turnInto } from "@editor-components/extensions/block-types";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, expect, test } from "vitest";
import { defineCallout } from "../src/callout";
import { toggleBlockquote } from "../src/blockquote";
import { setHeading } from "../src/heading";
import { undo } from "../src/history";
import { toggleBulletList, toggleOrderedList } from "../src/list";
import { setParagraph } from "../src/paragraph";
import { setToggleHeading } from "../src/toggle-heading";

const extension = union(defineBasicExtension(), defineCallout());
const builders = tagged(extension);
const { doc, p, h1, h2, ul, ol, li, quote } = builders;
/** A builder the schema has. */
const has = (builder: Builder | undefined): Builder => {
  if (!builder) throw new Error("Not in the schema");
  return builder;
};
const callout = has(builders.callout);
const toggleHeading = has(builders.toggle_heading);

describe("turnInto", () => {
  test("a bulleted item becomes a top-level heading; its children follow it out and its neighbours stay listed", () =>
    apply(
      extension,
      doc(ul(li(p("a")), li(p("<a>b"), ul(li(p("b1")))), li(p("c")))),
      turnInto(setHeading({ level: 1 })),
      doc(ul(li(p("a"))), h1("<a>b"), ul(li(p("b1"))), ul(li(p("c")))),
    ));

  test("a nested item becomes a heading under its parent item, as a child of it", () =>
    apply(
      extension,
      doc(ul(li(p("a")), li(p("b"), ul(li(p("<a>b1")))), li(p("c")))),
      turnInto(setHeading({ level: 2 })),
      doc(ul(li(p("a")), li(p("b"), h2("<a>b1")), li(p("c")))),
    ));

  test("several items become headings, and a nested one under them stays an item", () =>
    apply(
      extension,
      doc(ul(li(p("<a>a")), li(p("b"), ul(li(p("b1")))), li(p("c<b>")))),
      turnInto(setHeading({ level: 2 })),
      doc(h2("<a>a"), h2("b"), ul(li(p("b1"))), h2("c<b>")),
    ));

  test("an item becomes a toggle heading with its children inside", () =>
    apply(
      extension,
      doc(ul(li(p("a")), li(p("<a>b"), ul(li(p("b1")))), li(p("c")))),
      turnInto(setToggleHeading({ level: 1 }), { into: "toggle_heading", children: true }),
      doc(ul(li(p("a"))), toggleHeading(h1("<a>b"), ul(li(p("b1")))), ul(li(p("c")))),
    ));

  test("a bulleted item becomes a numbered one, keeping its children", () =>
    apply(
      extension,
      doc(ul(li(p("a")), li(p("<a>b"), ul(li(p("b1")))), li(p("c")))),
      turnInto(toggleOrderedList, { into: "ordered_list", children: true }),
      doc(ul(li(p("a"))), ol(li(p("<a>b"), ul(li(p("b1"))))), ul(li(p("c")))),
    ));

  test("a quote becomes text or a heading, leaving the quote", () => {
    apply(extension, doc(quote(p("<a>q"))), turnInto(setParagraph), doc(p("<a>q")));
    apply(extension, doc(quote(p("<a>q"))), turnInto(setHeading({ level: 1 })), doc(h1("<a>q")));
    apply(extension, doc(p("<a>q")), turnInto(toggleBlockquote, { into: "blockquote", children: true }), doc(quote(p("<a>q"))));
  });

  test("a quote in a callout is left at once, the rest of each staying", () =>
    apply(
      extension,
      doc(callout(quote(p("x"), p("<a>q")), p("y"))),
      turnInto(setHeading({ level: 1 })),
      doc(callout(quote(p("x"))), h1("<a>q"), callout(p("y"))),
    ));

  test("an item in a quote takes its children out with it", () =>
    apply(extension, doc(quote(ul(li(p("<a>b"), ul(li(p("b1"))))))), turnInto(setHeading({ level: 1 })), doc(h1("<a>b"), ul(li(p("b1"))))));

  test("a toggle heading becomes a heading; what was inside follows it", () =>
    apply(extension, doc(toggleHeading(h1("<a>h"), p("x"))), turnInto(setHeading({ level: 2 })), doc(h2("<a>h"), p("x"))));

  test("a heading becomes a bulleted item", () =>
    apply(extension, doc(h1("<a>h")), turnInto(toggleBulletList, { into: "bullet_list", children: true }), doc(ul(li(p("<a>h"))))));

  test("a block in no wrapper is up to the command", () => {
    apply(extension, doc(p("<a>t")), turnInto(setParagraph), null);
    apply(extension, doc(p("<a>t")), turnInto(setHeading({ level: 1 })), doc(h1("<a>t")));
  });

  test("one undo puts the item back", () => {
    const before = doc(ul(li(p("a")), li(p("<a>b"), ul(li(p("b1")))), li(p("c"))));
    const turned = apply(extension, before, turnInto(setHeading({ level: 1 })), doc(ul(li(p("a"))), h1("<a>b"), ul(li(p("b1"))), ul(li(p("c")))));
    let state = turned;
    undo(state, (tr) => (state = state.apply(tr)));
    expect(state.doc.eq(before)).toBe(true);
  });
});
