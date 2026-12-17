import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { toggleBold } from "../src/bold";
import { markdownMarks } from "../src/markdown-marks";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("marked text shows its Markdown, never in the document", () => {
  // marked text shows its Markdown, nested as written, kept up as marks change, and never in the document
  const { view, run, select } = (current = setup(union(basicSetup(), markdownMarks()), "<p>a <strong>b <em>c</em></strong> <code>d</code></p>"));
  const shown = () => view.dom.textContent;
  expect(shown()).toBe("a **b *c*** `d`");
  select(1, 2);
  run(toggleBold);
  expect(shown()).toBe("**a** **b *c*** `d`");
  expect(view.state.doc.textContent).toBe("a b c d");
});

test("at the caret only adjacent runs show their Markdown", () => {
  // at the caret, only the runs it is in or beside show theirs, and only the marks asked for
  const { view, select } = (current = setup(
    union(basicSetup(), markdownMarks({ delimiters: { strong: "**", em: "*" }, show: "at-caret" })),
    "<p>a <strong>b <em>c</em></strong> <code>d</code></p><p><em>e</em></p>",
  ));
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
