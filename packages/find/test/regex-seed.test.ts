import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { find, findOf } from "../src";

const b = tagged(union(basicSetup(), find()));

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// ⌘F looks for the selected text. With regular expressions on, the text goes in as a pattern
// unescaped, so the selection it was asked to find isn't found: `a+b` matches "ab", and `f(x)`
// doesn't compile.
test("⌘F with regular expressions finds the selection literally", () => {
  current = setup(union(basicSetup(), find()), b.doc(b.p("ab a+b f(x)")));
  const { view, run, select } = current;
  run(find.setQuery("", { regexp: true }));
  run(find.close);
  for (const [from, to, text] of [
    [4, 7, "a+b"],
    [8, 12, "f(x)"],
  ] as const) {
    select(from, to);
    expect(view.state.doc.textBetween(from, to)).toBe(text);
    run(find.open);
    const { matches, error } = findOf(view.state);
    expect({ text, error, found: matches.map((m) => view.state.doc.textBetween(m.from, m.to)) }).toEqual({ text, error: null, found: [text] });
    run(find.close);
  }
});
