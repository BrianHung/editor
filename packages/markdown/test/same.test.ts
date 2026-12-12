import { describe, test } from "vitest";
import { builders, markdownFor, same } from "./setup";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";

const { n, m, text, doc, p } = builders();

describe("lists", () => {
  test("tight, nested under an item's line", () =>
    same(
      "- a\n  - a.1\n- b\n\n3. three\n4. four\n",
      doc(
        n("bullet_list", n("list_item", p("a"), n("bullet_list", n("list_item", p("a.1")))), n("list_item", p("b"))),
        n("ordered_list", { order: 3 }, n("list_item", p("three")), n("list_item", p("four"))),
      ),
    ));

  test("a loose list: a blank line between items, and an item's paragraphs apart", () =>
    same("- one\n\n  more\n\n- two\n", doc(n("bullet_list", { tight: false }, n("list_item", p("one"), p("more")), n("list_item", p("two"))))));

  test("a loose list of one-line items stays loose", () =>
    same("1. one\n\n2. two\n", doc(n("ordered_list", { tight: false }, n("list_item", p("one")), n("list_item", p("two"))))));

  test("two lists in a row take other markers, two blank lines apart", () =>
    same(
      "- a\n\n\n* b\n\n1. c\n\n\n1) d\n",
      doc(
        n("bullet_list", n("list_item", p("a"))),
        n("bullet_list", n("list_item", p("b"))),
        n("ordered_list", n("list_item", p("c"))),
        n("ordered_list", n("list_item", p("d"))),
      ),
    ));

  test("a toggle list, its items' bodies indented", () =>
    same(
      ":::toggle\n- Summary\n\n  Hidden\n- Another\n\n:::\n",
      doc(n("toggle_list", n("list_item", p("Summary"), p("Hidden")), n("list_item", p("Another")))),
    ));
});

describe("flat lists", () => {
  const flat = markdownFor(union(defineBasicExtension({ lists: "flat" }), defineExtensionsMarkdown()));
  const f = builders(flat.schema);
  const item = (kind: string, ...children: Parameters<typeof f.p>) => f.n("list", { kind }, f.p(...children));

  test("a run of each kind is one list; runs of other kinds stand apart", () =>
    same(
      "- a\n- [x] done\n\n1. one\n2. two\n",
      f.doc(item("bullet", "a"), f.n("list", { kind: "task", checked: true }, f.p("done")), item("ordered", "one"), item("ordered", "two")),
      flat,
    ));

  test("a run with an item of several blocks is loose: a blank line between items", () =>
    same("- a\n\n  more\n\n- b\n", f.doc(f.n("list", { kind: "bullet" }, f.p("a"), f.p("more")), item("bullet", "b")), flat));

  test("a tight run's nested items, one line each", () =>
    same(
      "- a\n  1. b\n  2. c\n- d\n",
      f.doc(f.n("list", { kind: "bullet" }, f.p("a"), item("ordered", "b"), item("ordered", "c")), item("bullet", "d")),
      flat,
    ));

  test("items nested under an item's line, and toggles in a container", () =>
    same("- a\n  - b\n\n:::toggle\n- t\n\n:::\n", f.doc(f.n("list", { kind: "bullet" }, f.p("a"), item("bullet", "b")), item("toggle", "t")), flat));
});

describe("containers", () => {
  test("a container holding another has the longer fence", () =>
    same(
      '::::callout{icon="💡" color="gray"}\n:::callout{icon="⚠️" color="yellow"}\nInner\n\n:::\n\n::::\n',
      doc(n("callout", { icon: "💡", color: "gray" }, n("callout", { icon: "⚠️", color: "yellow" }, p("Inner")))),
    ));

  test("code with a line of colons in a container lengthens its fence", () =>
    same('::::callout{icon="💡" color="gray"}\n```\n:::\n```\n\n::::\n', doc(n("callout", { icon: "💡", color: "gray" }, n("code_block", ":::")))));

  test("a table's cells are written apart, on one line each", () =>
    same(
      "| A | **B** |\n| --- | --- |\n| 1 | 2 |\n",
      doc(
        n(
          "table",
          n("table_row", n("table_header", "A"), n("table_header", text("B", m("strong")))),
          n("table_row", n("table_cell", "1"), n("table_cell", "2")),
        ),
      ),
    ));
});
