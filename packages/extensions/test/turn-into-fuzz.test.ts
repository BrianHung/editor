import { createState, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { markdownOf } from "@editor-components/markdown";
import { collabPeers } from "@editor-components/test-utils";
import type { Node, Schema } from "prosemirror-model";
import { EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { defineCallout } from "../src/callout";
import { undo } from "../src/history";
import { defineExtensionsMarkdown } from "../src/markdown";

/** A seeded random number in [0, 1) (mulberry32). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A random document of every kind of block the nested lists have, nested up to three deep. */
function nestedDoc(schema: Schema, random: () => number): Node {
  const nodes = schema.nodes as Record<string, NonNullable<Schema["nodes"][string]>>;
  let n = 0;
  const text = () => schema.text(`t${n++}`);
  const pick = <T>(all: T[]) => all[Math.floor(random() * all.length)]!;
  const block = (depth: number): Node => {
    const r = random();
    if (depth > 2 || r < 0.35)
      return pick([
        () => nodes.paragraph!.create(null, text()),
        () => nodes.heading!.create({ level: 2 }, text()),
        () => nodes.checklist_item!.create(null, text()),
      ])();
    if (r < 0.65) {
      const items: Node[] = [];
      for (let i = 0, count = 1 + Math.floor(random() * 3); i < count; i++) {
        const content = [nodes.paragraph!.create(null, text())];
        if (random() < 0.4) content.push(block(depth + 1));
        items.push(nodes.list_item!.create(null, content));
      }
      return pick([nodes.bullet_list!, nodes.ordered_list!, nodes.toggle_list!]).create(null, items);
    }
    if (r < 0.75) return nodes.toggle_heading!.create(null, [nodes.heading!.create({ level: 1 }, text()), ...(random() < 0.6 ? [block(depth + 1)] : [])]);
    return pick([nodes.blockquote!, nodes.callout!]).create(null, [block(depth + 1), ...(random() < 0.6 ? [block(depth + 1)] : [])]);
  };
  const blocks: Node[] = [];
  for (let i = 0, count = 1 + Math.floor(random() * 4); i < count; i++) blocks.push(block(0));
  return nodes.doc!.create(null, blocks);
}

/** A random document of flat list items of every kind, quotes and toggle headings, nested up to three deep. */
function flatDoc(schema: Schema, random: () => number): Node {
  const nodes = schema.nodes as Record<string, NonNullable<Schema["nodes"][string]>>;
  let n = 0;
  const text = () => schema.text(`t${n++}`);
  const pick = <T>(all: T[]) => all[Math.floor(random() * all.length)]!;
  const block = (depth: number): Node => {
    const r = random();
    if (depth > 2 || r < 0.35) return pick([() => nodes.paragraph!.create(null, text()), () => nodes.heading!.create({ level: 2 }, text())])();
    if (r < 0.7) {
      const kind = pick(["bullet", "ordered", "task", "toggle"]);
      return nodes.list!.create({ kind }, [nodes.paragraph!.create(null, text()), ...(random() < 0.4 ? [block(depth + 1)] : [])]);
    }
    if (r < 0.8) return nodes.toggle_heading!.create(null, [nodes.heading!.create({ level: 1 }, text()), ...(random() < 0.6 ? [block(depth + 1)] : [])]);
    return pick([nodes.blockquote!, nodes.callout!]).create(null, [block(depth + 1), ...(random() < 0.6 ? [block(depth + 1)] : [])]);
  };
  const blocks: Node[] = [];
  for (let i = 0, count = 1 + Math.floor(random() * 4); i < count; i++) blocks.push(block(0));
  return nodes.doc!.create(null, blocks);
}

const texts = (doc: Node) => {
  const out: string[] = [];
  doc.descendants((node) => void (node.isText && out.push(node.text!)));
  return out.join("|");
};

describe("turnInto, fuzzed over every block type", () => {
  for (const [name, extension, make] of [
    ["nested lists", union(defineBasicExtension(), defineCallout()), nestedDoc],
    ["flat lists", union(defineBasicExtension({ lists: "flat" }), defineCallout()), flatDoc],
  ] as const) {
    test(`${name}: random selections never throw, the dry run agrees, nothing is lost, and one undo gives back the document`, () => {
      const base = createState(extension);
      const types = blockTypesOf(base).filter((type) => type.turnInto);
      const random = seeded(12);
      for (let round = 0; round < 400; round++) {
        const doc = make(base.schema, random);
        const positions: number[] = [];
        doc.descendants((node, pos) => {
          if (node.isTextblock) for (let i = 0; i <= node.content.size; i++) positions.push(pos + 1 + i);
        });
        const a = positions[Math.floor(random() * positions.length)]!;
        const b = random() < 0.4 ? a : positions[Math.floor(random() * positions.length)]!;
        let start = EditorState.create({ schema: base.schema, doc, plugins: base.plugins });
        start = start.apply(start.tr.setSelection(TextSelection.create(doc, Math.min(a, b), Math.max(a, b))));
        for (const type of types) {
          const where = `${type.id} on ${doc} from ${Math.min(a, b)} to ${Math.max(a, b)}`;
          let state = start;
          const answer = type.turnInto!(state);
          const ran = type.turnInto!(state, (tr) => (state = state.apply(tr)));
          expect(ran, where).toBe(answer);
          if (!ran) {
            expect(state.doc.eq(doc), where).toBe(true);
            continue;
          }
          state.doc.check();
          if (type.id === "code") expect(texts(state.doc).replace(/\n/g, "|"), where).toBe(texts(doc));
          else expect(texts(state.doc), where).toBe(texts(doc));
          undo(state, (tr) => (state = state.apply(tr)));
          expect(state.doc.toString(), `${where}, undone`).toBe(doc.toString());
        }
      }
    });
  }
});

describe("turnInto, a block already the kind with others", () => {
  const extension = union(defineBasicExtension(), defineCallout(), defineExtensionsMarkdown());
  const turn = (id: string) => blockTypesOf(createState(extension)).find((type) => type.id === id)!.turnInto!;

  test("a peer typing in the paragraph while it joins the bullet before it keeps the typing, in the list", () => {
    const {
      peers: [a, b],
      sync,
    } = collabPeers("<ul><li><p>a</p></li></ul><p>b</p>", { a: extension, b: extension });
    a!.edit((state) => {
      let made: Transaction | undefined;
      const selected = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3, state.doc.content.size - 1)));
      turn("bulleted-list")(selected, (tr) => void (made = tr));
      return made!;
    });
    b!.edit((state) => state.tr.insertText("!", state.doc.content.size - 1));
    sync();
    expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
    expect(a!.state.doc.toString()).toBe('doc(bullet_list(list_item(paragraph("a")), list_item(paragraph("b!"))))');
  });

  test("what it makes reads back from Markdown as it is", () => {
    for (const [html, id] of [
      ["<ul><li><p>a</p></li></ul><p>b</p>", "bulleted-list"],
      ["<ol><li><p>a</p></li></ol><p>b</p>", "numbered-list"],
      ["<blockquote><p>a</p></blockquote><p>b</p>", "quote"],
      ["<p>a</p><ul><li><p>b</p></li></ul><p>c</p>", "bulleted-list"],
    ] as const) {
      let state = createState(extension, { content: html });
      state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1, state.doc.content.size - 1)));
      expect(
        turn(id)(state, (tr) => (state = state.apply(tr))),
        html,
      ).toBe(true);
      expect(state.doc.childCount, html).toBe(1);
      const format = markdownOf(state);
      expect(format.parse(format.serialize(state.doc)).toString(), html).toBe(state.doc.toString());
    }
  });
});
