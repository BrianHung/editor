import { basicSetup } from "@editor-components/basic";
import { apply, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { codeBlockToParagraph, indentCode, newlineKeepingIndent, outdentCode, setCodeCaption, setCodeLanguage, setCodeWrap } from "../src";

// The basic set has code blocks, from this package.
const extension = basicSetup();
const builders = tagged<"code_figure" | "code_caption">(extension);
const { doc, p, pre, br } = builders;
const { code_figure: figure, code_caption: caption } = builders;

describe("indentCode", () => {
  test("indents at the cursor", () => apply(extension, doc(pre("a<a>b")), indentCode, doc(pre("a  <a>b"))));

  test("indents each line the selection reaches into", () => apply(extension, doc(pre("o<a>ne\ntw<b>o\nthree")), indentCode, doc(pre("  one\n  two\nthree"))));

  test("fails outside code", () => apply(extension, doc(p("a<a>")), indentCode, null));
});

describe("outdentCode", () => {
  test("takes up to one indent off each line", () => apply(extension, doc(pre("   o<a>ne\n t<b>wo")), outdentCode, doc(pre(" one\ntwo"))));

  test("is taken with nothing to take off, changing nothing", () => apply(extension, doc(pre("o<a>ne")), outdentCode, doc(pre("one"))));
});

describe("newlineKeepingIndent", () => {
  test("starts the next line at the indent of the one it leaves", () =>
    apply(extension, doc(pre("if (a) {\n  b<a>")), newlineKeepingIndent, doc(pre("if (a) {\n  b\n  <a>"))));
});

describe("codeBlockToParagraph", () => {
  test("turns the block into a paragraph at its very start, keeping its lines", () =>
    apply(extension, doc(pre("<a>a\nb")), codeBlockToParagraph, doc(p("<a>a", br(), "b"))));

  test("does nothing further in", () => apply(extension, doc(pre("a<a>b")), codeBlockToParagraph, null));
});

describe("setCodeLanguage", () => {
  test("sets the language of the block at the selection, by its name", () =>
    apply(extension, doc(pre("x<a>")), setCodeLanguage("PY"), doc(pre({ language: "python" }, "x"))));

  test("fails outside code", () => apply(extension, doc(p("x<a>")), setCodeLanguage("py"), null));

  test("fails on a block in that language already", () => apply(extension, doc(pre({ language: "python" }, "x<a>")), setCodeLanguage("PY"), null));
});

describe("setCodeWrap", () => {
  test("wraps the block's lines", () => apply(extension, doc(pre("x<a>")), setCodeWrap(true), doc(pre({ wrap: true }, "x"))));

  test("fails when they wrap already", () => apply(extension, doc(pre({ wrap: true }, "x<a>")), setCodeWrap(true), null));
});

describe("setCodeCaption", () => {
  test("fails when the caption is already that, or there is none to take away", () => {
    if (!figure || !caption) throw new Error("No captions in the schema");
    apply(extension, doc(figure(pre("x<a>"), caption("Setup"))), setCodeCaption("Setup"), null);
    apply(extension, doc(pre("x<a>")), setCodeCaption(null), null);
  });
});
