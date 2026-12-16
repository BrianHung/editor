import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test, vi } from "vitest";
import { defineDoc } from "../src/doc";
import { insertHardBreak } from "../src/hard-break";
import { defineParagraph } from "../src/paragraph";
import { defineText } from "../src/text";
import { type TypographyOptions, type TypographyRule, defaultTypographyRules, defineTypography } from "../src/typography";
import { defineBasicExtension } from "@editor-components/basic";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => {
  current?.destroy();
  vi.useRealTimers();
});
/** The default groups and `more`. */
const also = (...more: TypographyRule[]): TypographyOptions => ({ rules: [...defaultTypographyRules, ...more] });
/** The default groups but `less`. */
const without = (...less: TypographyRule[]): TypographyOptions => ({ rules: defaultTypographyRules.filter((rule) => !less.includes(rule)) });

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
    run(insertHardBreak);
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

  test("no rule runs while an IME composes; they run on what it gave once it ends", () => {
    vi.useFakeTimers();
    const { type, view } = page();
    view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    expect(view.composing).toBe(true);
    type(`他说"`);
    expect(view.state.doc.textContent).toBe(`他说"`);
    view.dom.dispatchEvent(new CompositionEvent("compositionend", { data: "" }));
    // prosemirror-inputrules runs its rules a moment after the composition ends.
    vi.runAllTimers();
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

  test("each group is made only when it is in `rules`", () => {
    const off = { rules: [] };
    const text = `"a" 'b' -- ... -> >= +/- (c) 1/2 `;
    expect(typed(text, off)).toBe(text);
    expect(typed(text, without("quotes"))).toBe(`"a" 'b' — … → ≥ ± © ½ `);
    expect(typed(text, without("symbols", "fractions"))).toBe("“a” ‘b’ — … → ≥ ± (c) 1/2 ");
  });

  test("guillemets, multiplication and superscripts are off unless asked for", () => {
    const text = "<<a>> 2x3 m^2 ";
    expect(typed(text)).toBe(text);
    expect(typed(text, also("guillemets", "multiplication", "superscripts"))).toBe("«a» 2×3 m² ");
  });

  test("<< and >> make guillemets", () => {
    expect(typed("<<Bonjour>> et <<salut>>", also("guillemets"))).toBe("«Bonjour» et «salut»");
  });

  test("x is × only between two numbers, never in a word or a hex number", () => {
    const on = also("multiplication");
    expect(typed("2x3, 4 x 4, 1.5x2 and 1920x1080 ", on)).toBe("2×3, 4 × 4, 1.5×2 and 1920×1080 ");
    expect(typed("2x3x4", on)).toBe("2×3×4");
    expect(typed("a2x3 v1x2 0x1F mix2 2xa 2 x3 2x 3", on)).toBe("a2x3 v1x2 0x1F mix2 2xa 2 x3 2x 3");
    // Han, kana and Hangul are written without spaces: a number after one is a word of its own.
    expect(typed("尺寸2x3米", on)).toBe("尺寸2×3米");
    // Full-width digits, as an IME gives them, are left alone.
    expect(typed("２x３", on)).toBe("２x３");
  });

  test("^2 and ^3 are ² and ³", () => {
    expect(typed("m^2 and cm^3", also("superscripts"))).toBe("m² and cm³");
  });

  test("≠, ≤ and ≥ from !=, <= and >=, in the math group", () => {
    expect(typed("a != b, c <= d, e >= f")).toBe("a ≠ b, c ≤ d, e ≥ f");
    expect(typed("a != b", without("math"))).toBe("a != b");
  });

  test("Backspace takes back a guillemet, a × and a ²", () => {
    const { type, press, view } = page(also("guillemets", "multiplication", "superscripts"));
    type("<<");
    press("Backspace");
    expect(view.state.doc.textContent).toBe("<<");
    type(" 2x3");
    expect(view.state.doc.textContent).toBe("<< 2×3");
    press("Backspace");
    expect(view.state.doc.textContent).toBe("<< 2x3");
    type(" m^2");
    press("Backspace");
    expect(view.state.doc.textContent).toBe("<< 2x3 m^2");
  });

  test("none of them while an IME composes; they run on what it gave once it ends", () => {
    vi.useFakeTimers();
    const { type, view } = page(also("guillemets", "multiplication", "superscripts"));
    view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    type("2x3");
    expect(view.state.doc.textContent).toBe("2x3");
    view.dom.dispatchEvent(new CompositionEvent("compositionend", { data: "" }));
    vi.runAllTimers();
    expect(view.state.doc.textContent).toBe("2×3");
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
    const extras = page(also("guillemets", "multiplication", "superscripts"), "<p><code>ab</code></p>");
    extras.select(2);
    extras.type("<<2x3^2");
    expect(extras.doc()).toBe(`doc(paragraph(code("a<<2x3^2b")))`);
    const code = page();
    code.type("```");
    code.type(`it's "x"...`);
    expect(code.doc()).toBe(`doc(code_block("it's \\"x\\"..."))`);
  });
});
