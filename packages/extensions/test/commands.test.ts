import { defineBasicExtension } from "@editor-components/basic";
import { createState, deleteBackward, union } from "@editor-components/core";
import { apply, type Builder, stateOf, tagged } from "@editor-components/test-utils";
import { type Command, NodeSelection, TextSelection } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { applyLastColor, blockColorOf, colorOf, recentColorsOf, rememberColor, setBackground, setBlockColor, setColor } from "../src/color";
import { continueOrLeaveList } from "../src/list";
import { defineTextAlign, setTextAlign } from "../src/text-align";
import { setToggleHeading } from "../src/toggle-heading";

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

  test("runs, dispatching nothing, on blocks already aligned", () =>
    expect(setTextAlign("center")(stateOf(extension, doc(p({ align: "center" }, "o<a>ne"))), () => expect.unreachable())).toBe(true));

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

  test("fails when every block already has it", () => apply(extension, doc(p({ color: "red" }, "<a>one")), setBlockColor({ color: "red" }), null));

  test("colors the innermost block that takes colors, the one blockColorOf reads", () => {
    const nested = defineBasicExtension({ color: { blocks: ["paragraph", "blockquote"] } });
    const { doc, p, blockquote } = tagged(nested);
    if (!blockquote) throw new Error("No blockquote in the schema");
    apply(nested, doc(blockquote(p("o<a>ne"))), setBlockColor({ background: "gray" }), doc(blockquote(p({ background: "gray" }, "one"))));
    expect(blockColorOf(stateOf(nested, doc(blockquote(p({ background: "gray" }, "o<a>ne"))))).background).toBe("gray");
    // A node selection of the paragraph: setBlockColor colors it, and blockColorOf reads it, not the quote.
    const selected = (node: ReturnType<typeof doc>) => {
      const state = stateOf(nested, node);
      return state.apply(state.tr.setSelection(NodeSelection.create(state.doc, 1)));
    };
    const quoted = doc(blockquote({ background: "blue" }, p({ background: "gray" }, "one")));
    expect(blockColorOf(selected(quoted)).background).toBe("gray");
    let state = selected(doc(blockquote({ background: "blue" }, p("one"))));
    setBlockColor({ background: "gray" })(state, (tr) => {
      state = state.apply(tr);
    });
    expect(state.doc.eq(quoted)).toBe(true);
  });
});

describe("setToggleHeading", () => {
  test("makes a paragraph a toggle heading", () => apply(extension, doc(p("Ti<a>tle")), setToggleHeading({ level: 2 }), doc(toggle(h2("Title")))));

  test("takes a heading's section in with it, up to the next heading of its level", () =>
    apply(extension, doc(h1("A<a>"), p("body"), h1("B")), setToggleHeading({ level: 1 }), doc(toggle(h1("A"), p("body")), h1("B"))));

  test("sets the level of the toggle heading it is in", () =>
    apply(extension, doc(toggle(h1("A<a>"), p("body"))), setToggleHeading({ level: 2 }), doc(toggle(h2("A"), p("body")))));

  test("fails on a toggle heading of that level", () => apply(extension, doc(toggle(h1("A<a>"), p("body"))), setToggleHeading({ level: 1 }), null));

  test("Backspace at its start leaves a plain heading with what was inside after it", () =>
    apply(extension, doc(toggle(h1("<a>A"), p("body"))), deleteBackward, doc(h1("<a>A"), p("body"))));
});

describe("continueOrLeaveList", () => {
  test("Enter in an empty item leaves the list", () =>
    apply(extension, doc(ul(li(p("one")), li(p("<a>")))), continueOrLeaveList, doc(ul(li(p("one"))), p("<a>"))));

  test("Enter in an empty nested item leaves every list", () =>
    apply(extension, doc(ul(li(p("one"), ul(li(p("<a>")))))), continueOrLeaveList, doc(ul(li(p("one"))), p("<a>"))));

  test("Enter in an item with text splits it", () =>
    apply(extension, doc(ul(li(p("one<a>two")))), continueOrLeaveList, doc(ul(li(p("one")), li(p("<a>two"))))));
});

describe("setColor and setBackground", () => {
  const color =
    builders.color ??
    (() => {
      throw new Error("No color in the schema");
    })();
  test("color the selected text", () => apply(extension, doc(p("o<a>ne<b>")), setColor("red"), doc(p("o", color({ color: "red" }, "ne")))));

  test("color a range's text, the cursor left where it is", () => {
    apply(extension, doc(p("o<a>ne"), p("two")), setBackground("red", { from: 1, to: 4 }), doc(p(color({ background: "red" }, "o<a>ne")), p("two")));
    apply(extension, doc(p("o<a>ne")), setColor("red", { from: 1, to: 4 }), doc(p(color({ color: "red" }, "o<a>ne"))));
  });

  test("fail when the text already has it, at a cursor or over a selection", () => {
    apply(extension, doc(p("o", color({ color: "red" }, "<a>ne<b>"))), setColor("red"), null);
    apply(extension, doc(p("o<a>ne<b>")), setBackground(null), null);
  });

  test("fail where the mark can't go: in code, as toggleMark does", () => {
    apply(extension, doc(pre("co<a>de<b>")), setColor("red"), null);
    apply(extension, doc(pre("co<a>de")), setBackground("yellow"), null);
  });

  test("over text and inline code, color only the text; over inline code alone, fail with no step", () => {
    const { code } = builders;
    if (!code) throw new Error("No code in the schema");
    const state = stateOf(extension, doc(p("<a>one", code("x<b>"))));
    setColor("red")(state, (tr) => {
      // One step, over the text: none for the code, where the mark doesn't go.
      expect(tr.steps.map((step) => step.toJSON())).toEqual([
        { stepType: "addMark", from: 1, to: 4, mark: { type: "color", attrs: { color: "red", background: null } } },
      ]);
    });
    apply(extension, doc(p(code("<a>x<b>"))), setColor("red"), null);
  });
});

test("a pasted <mark> is defineColor's highlight", () => {
  const state = createState(defineBasicExtension({ color: { highlight: "green" } }), { content: "<p><mark>hi</mark></p>" });
  expect(state.doc.firstChild?.firstChild?.marks[0]?.attrs).toEqual({ color: null, background: "green" });
});

test("recent colors are each editor's own, and ⌘⇧H's last-color command applies the latest", () => {
  const [one, two] = [0, 1].map(() => createState(extension, { content: "<p>hi</p>" }));
  if (!one || !two) throw new Error("No states");
  let state = one;
  const run = (command: Command) => command(state, (tr) => (state = state.apply(tr)));
  run(rememberColor({ kind: "background", color: "red" }));
  run(rememberColor({ kind: "color", color: "blue" }));
  expect(recentColorsOf(state)).toEqual([
    { kind: "color", color: "blue" },
    { kind: "background", color: "red" },
  ]);
  expect(recentColorsOf(two)).toEqual([]);
  expect(applyLastColor(two)).toBe(false);
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1, 3)));
  run(applyLastColor);
  expect(colorOf(state)).toBe("blue");
});
