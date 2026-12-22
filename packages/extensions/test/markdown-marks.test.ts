import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { bold } from "../src/bold";
import { markdownMarks } from "../src/markdown-marks";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("marked text shows its Markdown, never in the document", () => {
  // marked text shows its Markdown, nested as written, kept up as marks change, and never in the document
  const extension = union(basicSetup(), markdownMarks());
  const { doc, p, strong, em, code } = tagged<"strong" | "em" | "code">(extension);
  const { view, run, select } = (current = setup(extension, doc(p("a ", strong("b ", em("c")), " ", code("d")))));
  const shown = () => view.dom.textContent;
  expect(shown()).toBe("a **b *c*** `d`");
  select(1, 2);
  run(bold.toggle);
  expect(shown()).toBe("**a** **b *c*** `d`");
  expect(view.state.doc.textContent).toBe("a b c d");
});

test("at the caret only adjacent runs show their Markdown", () => {
  // at the caret, only the runs it is in or beside show theirs, and only the marks asked for
  const extension = union(basicSetup(), markdownMarks({ delimiters: { strong: "**", em: "*" }, show: "at-caret" }));
  const { doc, p, strong, em, code } = tagged<"strong" | "em" | "code">(extension);
  const { view, select } = (current = setup(extension, doc(p("a ", strong("b ", em("c")), " ", code("d")), p(em("e")))));
  const shown = () => view.dom.textContent;
  select(1);
  expect(shown()).toBe("a b c de");
  select(5); // in "c", inside the bold run too
  expect(shown()).toBe("a **b *c*** de");
  select(3); // at the bold run's start: beside it, outside the italic
  expect(shown()).toBe("a **b c** de");
  select(8); // after "d", code, which shows nothing
  expect(shown()).toBe("a b c de");
  select(5, 11); // from "c" to the end of "e", in the next line
  expect(shown()).toBe("a **b *c*** d*e*");
});
