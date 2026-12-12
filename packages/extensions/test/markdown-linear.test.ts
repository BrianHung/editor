import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import { expect, test } from "vitest";
import { defineExtensionsMarkdown } from "../src/markdown";

const markdown = markdownOf(createState(union(defineBasicExtension(), defineExtensionsMarkdown())));

/** The fastest of three runs of `work`, in milliseconds. */
function fastest(work: () => void): number {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    work();
    best = Math.min(best, performance.now() - start);
  }
  return best;
}

/**
 * How much longer `work` takes on four times the input. Linear work takes about 4 times as long,
 * quadratic about 16; anything under 8 is linear with room for a noisy machine.
 */
const growth = (work: (n: number) => void, n: number) =>
  fastest(() => work(4 * n)) /
  Math.max(
    fastest(() => work(n)),
    1,
  );

test("writing a row of to-dos takes time linear in their number", () => {
  const todos = (n: number) => markdown.parse(Array.from({ length: n }, (_, i) => `- [ ] t${i}`).join("\n"));
  const small = todos(2000);
  const large = todos(8000);
  expect(markdown.serialize(small).split("\n").length).toBe(2001);
  expect(growth((n) => markdown.serialize(n === 2000 ? small : large), 2000)).toBeLessThan(8);
});

test("reading toggle lists takes time linear in their number", () => {
  const toggles = (n: number) => Array.from({ length: n }, (_, i) => `:::toggle\n- t${i}\n  body\n:::\n`).join("\n");
  expect(markdown.parse(toggles(3)).childCount).toBe(3);
  expect(growth((n) => markdown.parse(toggles(n)), 2000)).toBeLessThan(8);
});

test("reading toggles holding to-dos takes time linear in their number, and keeps every toggle", () => {
  const toggles = (n: number) => Array.from({ length: n }, (_, i) => `::::toggle\n- t${i}\n\n  - [ ] d${i}\n\n::::\n`).join("\n");
  expect(markdown.parse(toggles(4000)).childCount).toBe(4000);
  expect(growth((n) => markdown.parse(toggles(n)), 2000)).toBeLessThan(8);
});
