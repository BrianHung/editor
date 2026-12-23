import { basicSetup } from "@editor-components/basic";
import { BlockSelection, blockSelection, isBlockSelection, keepBlockSelection } from "@editor-components/block-selection";
import { createState, union } from "@editor-components/core";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { table } from "@editor-components/table";
import { collapsibleHeading } from "@editor-components/extensions/collapsible-heading";
import { flatList } from "@editor-components/extensions/flat-list";
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";
import { heading } from "@editor-components/extensions/heading";
import { blockquote } from "@editor-components/extensions/blockquote";
import { callout } from "@editor-components/extensions/callout";
import { pageTitle } from "@editor-components/page";
import { NodeSelection, type Selection, TextSelection } from "prosemirror-state";
import type { Node } from "prosemirror-model";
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

test("every Turn into target turns a block however it is selected", () => {
  // a paragraph selected by a cursor, by its handle or as a block becomes every type Turn into offers, under a page's title too
  const setups = {
    basic: union(basicSetup(), collapsibleHeading(), blockSelection({ marquee: false, announce: false })),
    titled: union(basicSetup(), collapsibleHeading(), pageTitle({ placeholder: "Title" }), blockSelection({ marquee: false, announce: false })),
    flat: union(
      doc(),
      paragraph(),
      heading(),
      flatList(),
      collapsibleHeading(),
      blockquote(),
      callout(),
      pageTitle({ placeholder: "Title" }),
      blockSelection({ marquee: false, announce: false }),
    ),
  };
  const selections: Record<string, (doc: Node, pos: number) => Selection> = {
    text: (doc, pos) => TextSelection.create(doc, pos + 2),
    node: (doc, pos) => NodeSelection.create(doc, pos),
    block: (doc, pos) => BlockSelection.create(doc, pos, pos),
  };
  for (const [setup, extension] of Object.entries(setups)) {
    const base = createState(extension, { content: "<p>one</p><p>plain words</p>" });
    let pos = 0;
    base.doc.forEach((node, at) => void (node.textContent === "plain words" && (pos = at)));
    for (const [kind, select] of Object.entries(selections)) {
      const state = base.apply(base.tr.setSelection(select(base.doc, pos)));
      const refused = blockTypesOf(state)
        .filter((type) => type.turnInto && type.id !== "text" && !keepBlockSelection(type.turnInto)(state, () => {}))
        .map((type) => type.id);
      expect(refused, `${setup}, ${kind} selection`).toEqual([]);
    }
  }
});
