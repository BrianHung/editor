import { basicSetup } from "@editor-components/basic";
import { BlockSelection, blockSelection, isBlockSelection, keepBlockSelection } from "@editor-components/block-selection";
import { createState, union } from "@editor-components/core";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { table } from "@editor-components/table";
import { expect, test } from "vitest";

const extension = union(basicSetup(), table(), blockSelection({ marquee: false, announce: false }));

test("selected blocks stay selected through any Turn into", () => {
  // blocks selected as blocks and turned into any type stay selected, the dry run agreeing, with tables and code among them
  let seed = 7;
  const random = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return Math.floor((seed / 2 ** 31) * n);
  };
  let word = 0;
  const p = () => `<p>t${word++}</p>`;
  const table = () => `<table><tr><td>t${word++}</td><td>t${word++}</td></tr></table>`;
  const code = () => `<pre><code>t${word++}</code></pre>`;
  const block = (depth: number): string => {
    const k = random(depth > 1 ? 3 : 6);
    if (k === 0) return p();
    if (k === 1) return table();
    if (k === 2) return code();
    const items = Array.from({ length: 1 + random(2) }, () => `<li>${p()}${Array.from({ length: random(3) }, () => block(depth + 1)).join("")}</li>`).join("");
    return k === 3 ? `<ul>${items}</ul>` : k === 4 ? `<ol>${items}</ol>` : `<blockquote>${p()}${block(depth + 1)}</blockquote>`;
  };
  let turned = 0;
  for (let round = 0; round < 150; round++) {
    const base = createState(extension, { content: Array.from({ length: 1 + random(3) }, () => block(0)).join("") });
    const tops: number[] = [];
    base.doc.forEach((_, pos) => void tops.push(pos));
    const [a = 0, b = 0] = [tops[random(tops.length)], tops[random(tops.length)]].sort((x = 0, y = 0) => x - y);
    const start = base.apply(base.tr.setSelection(BlockSelection.create(base.doc, a, b)));
    for (const type of blockTypesOf(start)) {
      if (!type.turnInto) continue;
      let state = start;
      const command = keepBlockSelection(type.turnInto);
      const answer = command(state);
      const ran = command(state, (tr) => (state = state.apply(tr)));
      const where = `round ${round}, ${type.id} on ${start.doc} ${a}-${b}`;
      expect(ran, where).toBe(answer);
      if (!ran) continue;
      turned++;
      expect(isBlockSelection(state.selection), `${where} => ${state.doc}`).toBe(true);
    }
  }
  expect(turned).toBeGreaterThan(1000);
});
