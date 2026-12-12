import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { setBlockColor } from "../src/color";
import { continueOrLeaveList } from "../src/list";
import { defineTextAlign, setTextAlign } from "../src/text-align";
import { setToggleHeading, unsetToggleHeading } from "../src/toggle-heading";

const extension = union(defineBasicExtension({ color: { blocks: ["paragraph", "heading"] } }), defineTextAlign());
const builders = tagged(extension);
const { doc, p, h1, h2, ul, li, pre } = builders;
const toggle: Builder =
  builders.toggle_heading ??
  (() => {
    throw new Error("No toggle_heading in the schema");
  })();

describe("setTextAlign", () => {
  test("aligns each textblock the selection covers", () =>
    apply(
      extension,
      doc(p("o<a>ne"), h1("tw<b>o"), p("three")),
      setTextAlign("center"),
      doc(p({ align: "center" }, "one"), h1({ align: "center" }, "two"), p("three")),
    ));

  test("puts them back to the start with null", () => apply(extension, doc(p({ align: "right" }, "o<a>ne")), setTextAlign(null), doc(p("one"))));

  test("runs, changing nothing, on blocks already aligned", () =>
    apply(extension, doc(p({ align: "center" }, "o<a>ne")), setTextAlign("center"), doc(p({ align: "center" }, "one"))));

  test("fails where no block takes an alignment", () => apply(extension, doc(pre("x<a>")), setTextAlign("center"), null));
});

describe("setBlockColor", () => {
  test("colors the blocks the selection covers, keeping the other attribute", () =>
    apply(
      extension,
      doc(p({ background: "yellow" }, "o<a>ne"), p("tw<b>o")),
      setBlockColor({ color: "red" }),
      doc(p({ color: "red", background: "yellow" }, "one"), p({ color: "red" }, "two")),
    ));

  test("takes a color off with null", () => apply(extension, doc(p({ color: "red" }, "<a>one")), setBlockColor({ color: null }), doc(p("one"))));
});

describe("setToggleHeading", () => {
  test("makes a paragraph a toggle heading", () => apply(extension, doc(p("Ti<a>tle")), setToggleHeading({ level: 2 }), doc(toggle(h2("Title")))));

  test("takes a heading's section in with it, up to the next heading of its level", () =>
    apply(extension, doc(h1("A<a>"), p("body"), h1("B")), setToggleHeading({ level: 1 }), doc(toggle(h1("A"), p("body")), h1("B"))));

  test("sets the level of the toggle heading it is in", () =>
    apply(extension, doc(toggle(h1("A<a>"), p("body"))), setToggleHeading({ level: 2 }), doc(toggle(h2("A"), p("body")))));

  test("unsetToggleHeading leaves a plain heading with what was inside after it", () =>
    apply(extension, doc(toggle(h1("A<a>"), p("body"))), unsetToggleHeading, doc(h1("A<a>"), p("body"))));
});

describe("continueOrLeaveList", () => {
  test("Enter in an empty item leaves the list", () =>
    apply(extension, doc(ul(li(p("one")), li(p("<a>")))), continueOrLeaveList, doc(ul(li(p("one"))), p("<a>"))));

  test("Enter in an empty nested item leaves every list", () =>
    apply(extension, doc(ul(li(p("one"), ul(li(p("<a>")))))), continueOrLeaveList, doc(ul(li(p("one"))), p("<a>"))));

  test("Enter in an item with text splits it", () =>
    apply(extension, doc(ul(li(p("one<a>two")))), continueOrLeaveList, doc(ul(li(p("one")), li(p("<a>two"))))));
});
