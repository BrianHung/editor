import { basicSetup } from "@editor-components/basic";
import { BlockSelection, blockSelection, isBlockSelection, keepBlockSelection } from "@editor-components/block-selection";
import { createState, union } from "@editor-components/core";
import { activeBlockTypeOf, blockTypesOf } from "@editor-components/extensions/block-types";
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
  // A quote, a callout or code blocks, selected as a node, as text across two blocks or as blocks, is
  // its own kind, and can be turned into every other: code into a toggle heading as into a heading.
  const blocks = union(basicSetup(), callout(), collapsibleHeading(), blockSelection({ marquee: false, announce: false }));
  const sources = {
    quote: "<blockquote><p>one</p><p>two</p></blockquote><p>after</p>",
    callout: '<aside data-node="callout"><p>one</p><p>two</p></aside><p>after</p>',
    code: "<pre><code>one</code></pre><pre><code>two</code></pre><p>after</p>",
  };
  for (const [source, content] of Object.entries(sources)) {
    const base = createState(blocks, { content });
    const at = (word: string) => {
      let pos = 0;
      base.doc.descendants((node, p) => void (node.isText && node.text === word && (pos = p)));
      return pos;
    };
    // The last block before the closing paragraph: the quote itself, or the second code block.
    const last = base.doc.content.size - (base.doc.lastChild?.nodeSize ?? 0) - base.doc.child(base.doc.childCount - 2).nodeSize;
    const kinds: Record<string, Selection> = {
      node: NodeSelection.create(base.doc, 0),
      text: TextSelection.create(base.doc, at("one"), at("two") + 3),
      block: BlockSelection.create(base.doc, 0, last),
    };
    for (const [kind, selection] of Object.entries(kinds)) {
      const state = base.apply(base.tr.setSelection(selection));
      const where = `${source}, ${kind} selection`;
      expect(activeBlockTypeOf(state)?.id, where).toBe(source);
      const refused = blockTypesOf(state)
        .filter((type) => type.turnInto && type.id !== source && !keepBlockSelection(type.turnInto)(state))
        .map((type) => type.id);
      expect(refused, where).toEqual([]);
    }
    if (source !== "code") continue;
    for (const [kind, selection] of Object.entries(kinds)) {
      let state = base.apply(base.tr.setSelection(selection));
      const toggle = blockTypesOf(state).find((type) => type.id === "toggle-heading-2")?.turnInto;
      expect(toggle && keepBlockSelection(toggle)(state, (tr) => (state = state.apply(tr))), kind).toBe(true);
      expect(state.doc.firstChild?.type.name, kind).toBe("toggle_heading");
      expect(state.doc.firstChild?.firstChild?.textContent, kind).toBe("one");
    }
  }
});
