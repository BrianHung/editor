import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { closeFind, defineFind, findOf, openFind, setFindQuery } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// ⌘F looks for the selected text. With regular expressions on, the text goes in as a pattern
// unescaped, so the selection it was asked to find isn't found: `a+b` matches "ab", and `f(x)`
// doesn't compile.
test("⌘F with regular expressions on finds the selected text itself", () => {
  current = setup(union(defineBasicExtension(), defineFind()), "<p>ab a+b f(x)</p>");
  const { view, run, select } = current;
  run(setFindQuery("", { regex: true }));
  run(closeFind);
  for (const [from, to, text] of [
    [4, 7, "a+b"],
    [8, 12, "f(x)"],
  ] as const) {
    select(from, to);
    expect(view.state.doc.textBetween(from, to)).toBe(text);
    run(openFind);
    const { matches, error } = findOf(view.state);
    expect({ text, error, found: matches.map((m) => view.state.doc.textBetween(m.from, m.to)) }).toEqual({ text, error: null, found: [text] });
    run(closeFind);
  }
});
