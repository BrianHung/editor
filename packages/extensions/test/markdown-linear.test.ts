import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import { expect, test } from "vitest";
import { defineExtensionsMarkdown } from "../src/markdown";

const markdown = markdownOf(createState(union(defineBasicExtension(), defineExtensionsMarkdown())));

/**
 * How much longer `work` takes on four times the input: the fastest of seven runs of each, taken in
 * turn so a busy spell slows both alike. Linear work takes about 4 times as long, quadratic about
 * 16. A machine loaded hard enough can still slow the large runs more than the small ones, so a
 * ratio over 8 is measured again, up to three times: quadratic work is over 8 every time.
 */
function growth(work: (n: number) => void, n: number): number {
  let ratio = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < 3 && ratio >= 8; attempt++) {
    let [small, large] = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    for (let i = 0; i < 7; i++) {
      let start = performance.now();
      work(n);
      small = Math.min(small, performance.now() - start);
      start = performance.now();
      work(4 * n);
      large = Math.min(large, performance.now() - start);
    }
    ratio = Math.min(ratio, large / Math.max(small, 1));
  }
  return ratio;
}

// Each test runs its work dozens of times over thousands of blocks: seconds alone, far longer on a
// loaded machine, so the time allowed is generous.
const slow = { timeout: 120_000 };

test("writing a row of to-dos takes time linear in their number", slow, () => {
  const todos = (n: number) => markdown.parse(Array.from({ length: n }, (_, i) => `- [ ] t${i}`).join("\n"));
  // Large enough that the small run takes several milliseconds, so noise doesn't decide the ratio.
  const small = todos(4000);
  const large = todos(16000);
  expect(markdown.serialize(small).split("\n").length).toBe(4001);
  expect(growth((n) => markdown.serialize(n === 4000 ? small : large), 4000)).toBeLessThan(8);
});

test("reading toggle lists takes time linear in their number", slow, () => {
  const toggles = (n: number) => Array.from({ length: n }, (_, i) => `:::toggle\n- t${i}\n  body\n:::\n`).join("\n");
  expect(markdown.parse(toggles(3)).childCount).toBe(3);
  expect(growth((n) => markdown.parse(toggles(n)), 2000)).toBeLessThan(8);
});

test("reading toggles holding to-dos takes time linear in their number, and keeps every toggle", slow, () => {
  const toggles = (n: number) => Array.from({ length: n }, (_, i) => `::::toggle\n- t${i}\n\n  - [ ] d${i}\n\n::::\n`).join("\n");
  expect(markdown.parse(toggles(4000)).childCount).toBe(4000);
  expect(growth((n) => markdown.parse(toggles(n)), 2000)).toBeLessThan(8);
});
