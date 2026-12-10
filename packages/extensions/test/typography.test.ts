import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { type TypographyOptions, defineDoc, defineParagraph, defineText, defineTypography, insertHardBreak } from "../src";
import { defineBasicExtension } from "../src/basic";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (options?: TypographyOptions, content = "<p></p>") => (current = setup(union(defineBasicExtension(), defineTypography(options)), content));
const typed = (text: string, options?: TypographyOptions) => {
  const { type, view } = page(options);
  type(text);
  return view.state.doc.textContent;
};

describe("typography", () => {
  test("quotes open at the start, after a space or a bracket, and close elsewhere, apostrophes too", () => {
    expect(typed(`"Hi," she said. 'It's (sort of) "done."'`)).toBe("“Hi,” she said. ‘It’s (sort of) “done.”’");
    expect(typed(`("a") ['b']`)).toBe("(“a”) [‘b’]");
  });

  test("a quote opens after a dash or a line break", () => {
    expect(typed(`He said--"no"`)).toBe("He said—“no”");
    const { type, run, view } = page();
    type("a");
    run(insertHardBreak());
    type(`"b"`);
    expect(view.state.doc.textContent).toBe("a“b”");
  });

  test("ellipsis, dashes, arrows and signs", () => {
    expect(typed("wait... a -- b ")).toBe("wait… a — b ");
    expect(typed("a -> b <- c >= d <= e != f +/- g")).toBe("a → b ← c ≥ d ≤ e ≠ f ± g");
  });

  test('`" ` at the start of a block still makes a quote', () => {
    const { type, doc } = page();
    type('" a');
    expect(doc()).toBe('doc(blockquote(paragraph("a")))');
  });

  test("--- makes a divider, never a dash and a hyphen", () => {
    const { type, doc } = page();
    type("---");
    expect(doc()).toBe("doc(horizontal_rule, paragraph)");
    expect(typed("a --- b")).toBe("a --- b");
  });

  test("in CJK text a quote opens after a letter unless one is open, and after full-width punctuation", () => {
    expect(typed(`他说"你好"`)).toBe("他说“你好”");
    expect(typed(`他说："好"，（"对"）`)).toBe("他说：“好”，（“对”）");
    expect(typed(`「'a'」`)).toBe("「‘a’」");
  });

  test("an apostrophe for a decade's century turns round: '90s", () => {
    expect(typed("the '90s and '05")).toBe("the ’90s and ‘05");
    expect(typed("'90s")).toBe("’90s");
  });

  test("no rule runs while an IME composes; they run on what it gave once it ends", async () => {
    const { type, view } = page();
    view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    expect(view.composing).toBe(true);
    type(`他说"`);
    expect(view.state.doc.textContent).toBe(`他说"`);
    view.dom.dispatchEvent(new CompositionEvent("compositionend", { data: "" }));
    // prosemirror-inputrules runs its rules a moment after the composition ends.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(view.composing).toBe(false);
    expect(view.state.doc.textContent).toBe("他说“");
  });

  test("©, ® and ™, in either case", () => {
    expect(typed("(c) (R) Acme(tm) (TM)")).toBe("© ® Acme™ ™");
  });

  test("fractions only as a word of their own, once a space follows", () => {
    expect(typed("1/2 cup, 1/4 inch, 3/4 mile")).toBe("½ cup, ¼ inch, ¾ mile");
    expect(typed("1/2/2026 and 11/2 ")).toBe("1/2/2026 and 11/2 ");
  });

  test("each group turns off with its option", () => {
    const off = { quotes: false, dashes: false, ellipsis: false, arrows: false, math: false, symbols: false, fractions: false };
    const text = `"a" 'b' -- ... -> >= +/- (c) 1/2 `;
    expect(typed(text, off)).toBe(text);
    expect(typed(text, { quotes: false })).toBe(`"a" 'b' — … → ≥ ± © ½ `);
    expect(typed(text, { symbols: false, fractions: false })).toBe("“a” ‘b’ — … → ≥ ± (c) 1/2 ");
  });

  test("Backspace right after a conversion takes it back", () => {
    const { type, press, view } = page();
    type("don'");
    expect(view.state.doc.textContent).toBe("don’");
    press("Backspace");
    expect(view.state.doc.textContent).toBe("don'");
    type("t ...");
    press("Backspace");
    expect(view.state.doc.textContent).toBe("don't ...");
  });

  test("Backspace takes one back without the history extension", () => {
    const { type, press, view } = (current = setup(union(defineDoc(), defineParagraph(), defineText(), defineTypography()), "<p></p>"));
    type("(c)");
    expect(view.state.doc.textContent).toBe("©");
    press("Backspace");
    expect(view.state.doc.textContent).toBe("(c)");
  });

  test("Backspace takes back a Markdown shortcut too, as it does with or without typography", () => {
    for (const extension of [defineBasicExtension(), union(defineBasicExtension(), defineTypography())]) {
      const { type, press, doc } = (current = setup(extension, "<p></p>"));
      type("## ");
      expect(doc()).toBe("doc(heading)");
      press("Backspace");
      expect(doc()).toBe('doc(paragraph("## "))');
      current.destroy();
      current = undefined;
    }
  });

  test("never in inline code or a code block", () => {
    const { type, select, doc } = page(undefined, "<p><code>ab</code></p>");
    select(2);
    type(`"x"...(c)`);
    expect(doc()).toBe(`doc(paragraph(code("a\\"x\\"...(c)b")))`);
    const code = page();
    code.type("```");
    code.type(`it's "x"...`);
    expect(code.doc()).toBe(`doc(code_block("it's \\"x\\"..."))`);
  });
});
