import { expect, test } from "vitest";
import { markdown } from "./setup";

// `code` excludes every other mark (`excludes: "_"`), so prosemirror-markdown's `openMark(code)`
// drops the enclosing strong/em/link from the parse stack, and `closeMark(code)` never puts it back:
// everything after the inline code loses the mark. Normal LLM / pasted Markdown.
test.each([
  ["**Run `npm i` first**", "strong"],
  ["*a `b` c*", "em"],
  ["[see `x` here](http://a)", "link"],
  ["~~a `b` c~~", "strike"],
])("%s keeps its %s after the inline code", (source, mark) => {
  const para = markdown.parse(source).firstChild!;
  const last = para.lastChild!;
  expect(last.marks.map((m) => m.type.name)).toContain(mark);
});

// The same for a mark that opens and closes around content (superscript excludes subscript).
test("<sub>a<sup>b</sup>c</sub> keeps its subscript after the superscript", () => {
  const para = markdown.parse("<sub>a<sup>b</sup>c</sub>").firstChild!;
  expect(para.lastChild!.marks.map((m) => m.type.name)).toEqual(["subscript"]);
});
