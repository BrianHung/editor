import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import type { Node, Schema } from "prosemirror-model";
import { describe, expect, test } from "vitest";
import { defineExtensionsMarkdown } from "../src/markdown";

const state = createState(union(defineBasicExtension(), defineExtensionsMarkdown()));
const markdown = markdownOf(state);

/** A seeded random number in [0, 1) (mulberry32). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A random document of paragraphs, to-dos, lists, toggle lists and toggle headings, nested up to three deep. */
function randomDoc(schema: Schema, random: () => number): Node {
  const nodes = schema.nodes as Record<string, NonNullable<Schema["nodes"][string]>>;
  let n = 0;
  const text = () => schema.text(`t${n++}`);
  const pick = <T>(all: T[]) => all[Math.floor(random() * all.length)]!;
  const blocks = (depth: number, count: number) => Array.from({ length: count }, () => block(depth));
  const block = (depth: number): Node => {
    const r = random();
    if (depth > 2 || r < 0.4)
      return pick([() => nodes.paragraph!.create(null, text()), () => nodes.checklist_item!.create({ checked: random() < 0.5 }, text())])();
    if (r < 0.7) {
      const items = Array.from({ length: 1 + Math.floor(random() * 3) }, () =>
        nodes.list_item!.create(null, [nodes.paragraph!.create(null, text()), ...(random() < 0.6 ? blocks(depth + 1, 1 + Math.floor(random() * 2)) : [])]),
      );
      return pick([nodes.toggle_list!, nodes.bullet_list!]).create(null, items);
    }
    return nodes.toggle_heading!.create(null, [nodes.heading!.create({ level: 2 }, text()), ...blocks(depth + 1, Math.floor(random() * 3))]);
  };
  // Blocks of one kind side by side would read back as one list; a paragraph between keeps them apart.
  const out: Node[] = [];
  for (const next of blocks(0, 1 + Math.floor(random() * 4))) out.push(next, nodes.paragraph!.create(null, text()));
  return nodes.doc!.create(null, out);
}

describe("toggles holding to-dos in Markdown", () => {
  test("a toggle list or toggle heading with a to-do inside reads as written", () => {
    expect(markdown.parse("::::toggle\n- a\n\n  - [ ] b\n\n::::\n\nafter\n").toString()).toBe(
      'doc(toggle_list(list_item(paragraph("a"), checklist_item("b"))), paragraph("after"))',
    );
    expect(markdown.parse(":::toggle\n## h\n\n- [x] t\n:::\n").toString()).toBe('doc(toggle_heading(heading("h"), checklist_item("t")))');
  });

  test("random documents of toggles, lists and to-dos round-trip", () => {
    const random = seeded(7);
    for (let round = 0; round < 1000; round++) {
      const doc = randomDoc(state.schema, random);
      const written = markdown.serialize(doc);
      expect(markdown.parse(written).toString(), written).toBe(doc.toString());
    }
  });
});
