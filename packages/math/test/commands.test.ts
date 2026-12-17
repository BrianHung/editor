import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, stateOf, tagged } from "@editor-components/test-utils";
import { describe, expect, test } from "vitest";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { closeMath, math, insertMathBlock, insertMathInline, openMathAt, setMathSource } from "../src";

const extension = union(basicSetup(), math());
const builders = tagged(extension);
const { doc, p, pre } = builders;
const need = (name: string): Builder => {
  const builder = (builders as unknown as Record<string, Builder | undefined>)[name];
  if (!builder) throw new Error(`No ${name} in the schema`);
  return builder;
};
const mathInline = need("math_inline");
const block = need("math_block");

describe("insertMathInline", () => {
  test("makes the selected text an equation's source", () =>
    apply(extension, doc(p("a <a>x^2<b> b")), insertMathInline, doc(p("a ", mathInline("x^2"), " b"))));

  test("puts an empty equation in at the cursor", () => apply(extension, doc(p("a<a>b")), insertMathInline, doc(p("a", mathInline(), "b"))));

  test("fails in code, and across lines", () => {
    apply(extension, doc(pre("x<a>")), insertMathInline, null);
    apply(extension, doc(p("a<a>b"), p("c<b>d")), insertMathInline, null);
  });
});

describe("insertMathBlock", () => {
  test("takes an empty line's place, selected", () => apply(extension, doc(p("Intro"), p("<a>")), insertMathBlock, doc(p("Intro"), "<a>", block())));

  test("goes after the line the selection ends in", () =>
    apply(extension, doc(p("on<a>e"), p("two")), insertMathBlock, doc(p("one"), "<a>", block(), p("two"))));
});

describe("open equations", () => {
  test("openMathAt fails where there is no equation", () => apply(extension, doc(p("x<a>")), openMathAt(1), null));

  test("closeMath and setMathSource fail with no equation open", () => {
    apply(extension, doc(p("a", mathInline("x"), "<a>")), closeMath, null);
    apply(extension, doc(p("a", mathInline("x"), "<a>")), setMathSource("y"), null);
  });

  test("setMathSource fails on the source the equation has", () => {
    let state = stateOf(extension, doc(p("a", mathInline("x"), "<a>")));
    openMathAt(2)(state, (tr) => (state = state.apply(tr)));
    expect(setMathSource("x")(state, () => expect.unreachable())).toBe(false);
    expect(setMathSource("y")(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(state.doc.child(0).child(1).textContent).toBe("y");
  });
});

test("Turn into Block equation makes a line's text the equation's TeX", () => {
  const type = blockTypesOf(stateOf(extension, doc(p("x")))).find((t) => t.id === "math-block");
  apply(extension, doc(p("Intro"), p("x^<a>2")), type!.turnInto!, doc(p("Intro"), block("x^2")));
});
