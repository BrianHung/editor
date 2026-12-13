import { createState, defineNodeAttr, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/basic";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { markdownOf } from "@editor-components/markdown";
import { collabPeers } from "@editor-components/test-utils";
import type { Node, Schema } from "prosemirror-model";
import { EditorState, TextSelection, type Transaction } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { defineCallout } from "../src/callout";
import { defineTable } from "@editor-components/table";
import { undo } from "../src/history";
import { defineExtensionsMarkdown } from "../src/markdown";

/** A seeded random number in [0, 1) (mulberry32). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Blocks with no text of their own, or none a text selection can end in: a divider, captioned code, a table. */
function leafOf(schema: Schema, random: () => number, text: () => Node): Node {
  const nodes = schema.nodes as Record<string, NonNullable<Schema["nodes"][string]>>;
  const r = random();
  if (r < 0.5) return nodes.horizontal_rule!.create();
  if (r < 0.8) return nodes.code_figure!.create(null, [nodes.code_block!.create(null, text()), nodes.code_caption!.create(null, text())]);
  return nodes.table!.create(null, nodes.table_row!.create(null, [nodes.table_cell!.create(null, text()), nodes.table_cell!.create(null, text())]));
}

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
        () => leafOf(schema, random, text),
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
    if (depth > 2 || r < 0.35)
      return pick([() => nodes.paragraph!.create(null, text()), () => nodes.heading!.create({ level: 2 }, text()), () => leafOf(schema, random, text)])();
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

/** Each textblock's text, with its id and how many items it is in (a list item, a to-do, a flat list's item), counting its own. */
function lines(doc: Node): Map<string, { id: unknown; level: number }> {
  const out = new Map<string, { id: unknown; level: number }>();
  const isItem = (node: Node) => ["list_item", "checklist_item", "list"].includes(node.type.name);
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const $pos = doc.resolve(pos + 1);
    let level = 0;
    for (let d = $pos.depth; d > 0; d--) if (isItem($pos.node(d))) level++;
    out.set(node.textContent, { id: node.attrs.id, level });
    return false;
  });
  return out;
}

/**
 * The texts of the item titles between `from` and `to` that aren't in another selected title's item,
 * which takes them in with it: the items a list-to-list Turn into keeps at their level.
 */
function titles(doc: Node, from: number, to: number): string[] {
  const out: string[] = [];
  doc.nodesBetween(from, to, (node, pos, parent, index) => {
    if (!node.isTextblock) return true;
    const $pos = doc.resolve(pos);
    const under = (d: number) => {
      const title = $pos.node(d).firstChild;
      const start = $pos.start(d);
      return !!title?.isTextblock && start < to && start + title.nodeSize > from;
    };
    let taken = false;
    for (let d = $pos.depth - 1; d > 0 && !taken; d--) taken = $pos.index(d) > 0 && under(d);
    if (parent && ["list_item", "list"].includes(parent.type.name) && index === 0 && !taken) out.push(node.textContent);
    return false;
  });
  return out;
}

/**
 * An id on every block, as block-ids keeps one, but without its plugin, which would give back an id
 * a command dropped: the command itself must keep it.
 */
const ids = defineNodeAttr({ type: (type) => type.isBlock && !type.isLeaf && type !== type.schema.topNodeType, attr: "id", default: null });

const texts = (doc: Node) => {
  const out: string[] = [];
  doc.descendants((node) => void (node.isText && out.push(node.text!)));
  return out.join("|");
};

describe("turnInto, fuzzed over every block type", () => {
  for (const [name, extension, make] of [
    ["nested lists", union(defineBasicExtension(), defineCallout(), defineTable(), ids), nestedDoc],
    ["flat lists", union(defineBasicExtension({ lists: "flat" }), defineCallout(), defineTable(), ids), flatDoc],
  ] as const) {
    // Each round asks every type twice and undoes it, about 15,000 commands in all; that takes a
    // few seconds alone and far longer on a loaded machine, so the time allowed is generous.
    test(`${name}: random selections never throw, the dry run agrees, a yes changes the document, nothing is lost, each block keeps its id, an item made another kind of item keeps its level, and one undo gives back the document`, {
      timeout: 120_000,
    }, () => {
      const base = createState(extension);
      const types = blockTypesOf(base).filter((type) => type.turnInto);
      const random = seeded(12);
      for (let round = 0; round < 400; round++) {
        const made = make(base.schema, random);
        // Every block given an id, as block-ids gives them.
        const named = EditorState.create({ schema: base.schema, doc: made }).tr;
        let id = 0;
        made.descendants((node, pos) => void ("id" in node.attrs && named.setNodeAttribute(pos, "id", `id${id++}`)));
        const doc = named.doc;
        const positions: number[] = [];
        doc.descendants((node, pos) => {
          if (node.isTextblock) for (let i = 0; i <= node.content.size; i++) positions.push(pos + 1 + i);
        });
        if (!positions.length) continue;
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
          expect(state.doc.eq(doc), `${where} changed nothing`).toBe(false);
          if (type.id === "code") expect(texts(state.doc).replace(/\n/g, "|"), where).toBe(texts(doc));
          else expect(texts(state.doc), where).toBe(texts(doc));
          const before = lines(doc);
          const kept = titles(doc, Math.min(a, b), Math.max(a, b));
          // A to-do in nested lists is a block of its own, which holds no items: an item's children follow it out.
          const levels = type.group === "list" && (type.node !== "checklist_item" || kept.length === 1);
          for (const [text, { id, level }] of lines(state.doc)) {
            // Lines made one (code) keep the first one's id.
            expect(id, `${where}: the id of ${text}`).toBe(before.get(text.split("\n")[0]!)?.id);
            if (levels && kept.includes(text)) expect(level, `${where}: the level of ${text}`).toBe(before.get(text)?.level);
          }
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
