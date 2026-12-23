import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { codeBlock } from "@editor-components/code-block";
import { columns } from "@editor-components/columns";
import { createState, type Extension, union } from "@editor-components/core";
import { embed } from "@editor-components/embed";
import { callout } from "@editor-components/extensions/callout";
import { checklist } from "@editor-components/extensions/checklist";
import { flatList } from "@editor-components/extensions/flat-list";
import { collapsibleHeading } from "@editor-components/extensions/collapsible-heading";
import { collapsibleList } from "@editor-components/extensions/collapsible-list";
import { markdownOf } from "@editor-components/markdown";
import { image, video } from "@editor-components/media";
import type { Node, NodeType } from "prosemirror-model";
import { describe, expect, test } from "vitest";

// Markdown rules that rewrite tokens run in the order their extensions are added: each must read
// the others' tokens, whatever that order is. A feature's `markdown`, put before the features, moves
// its rules to that place in the order.
const parts = [callout(), columns(), codeBlock(), image(), video(), embed()];
const rules: [string, () => Extension][] = [
  ["extensions", () => union(checklist.markdown, collapsibleList.markdown, collapsibleHeading.markdown, flatList.markdown, callout.markdown)],
  ["columns", () => columns.markdown],
  ["code", () => codeBlock.markdown()],
  ["media", () => union(image.markdown, video.markdown)],
  ["embed", () => embed.markdown],
];
const orders = (items: typeof rules): (typeof rules)[] =>
  items.length < 2 ? [items] : items.flatMap((item, i) => orders([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]));
const formatsOf = (lists: "nested" | "flat") =>
  orders(rules).map((order) => ({
    name: order.map(([name]) => name).join(", "),
    markdown: markdownOf(createState(union(...order.map(([, rule]) => rule()), lists === "flat" ? flatListSetup() : basicSetup(), ...parts))),
  }));
const formats = formatsOf("nested");

/** A seeded random number in [0, 1) (mulberry32). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** The document's node types and text, in order: what a round trip keeps (not a list's tightness or numbers). */
const shape = (doc: Node) => {
  const out: string[] = [];
  doc.descendants((node) => void out.push(node.isText ? node.text! : node.type.name));
  return out.join(" ");
};

describe("Markdown read with the rules in any order", () => {
  test("toggles holding captioned code or images read back", () => {
    // a toggle holding a captioned code block or an image, and a list holding one before a to-do, read back
    for (const { name, markdown } of formats) {
      expect(markdown.parse(':::toggle\n## h\n\n```ts {caption="cap"}\nx\n```\n:::\n\nafter\n').toString(), name).toBe(
        'doc(toggle_heading(heading("h"), code_figure(code_block("x"), code_caption("cap"))), paragraph("after"))',
      );
      expect(markdown.parse(":::toggle\n- a\n\n  ![i](https://e.com/a.png)\n:::\n\nafter\n").toString(), name).toBe(
        'doc(toggle_list(list_item(paragraph("a"), image)), paragraph("after"))',
      );
      expect(markdown.parse('- a\n\n  ```ts {caption="cap"}\n  x\n  ```\n- [ ] b\n- c\n').toString(), name).toBe(
        'doc(bullet_list(list_item(paragraph("a"), code_figure(code_block("x"), code_caption("cap")))), checklist_item("b"), bullet_list(list_item(paragraph("c"))))',
      );
    }
  });

  test("rule order doesn't change Markdown reads", () => {
    // Markdown that more than one rule rewrites reads the same in every order: images in captions and in to-dos, nested and flat
    const corpus = [
      ':::embed{url="https://www.youtube.com/watch?v=abc"}\n![](x.png)\n:::\n',
      ':::video{src="https://e.com/v.mp4"}\n![a](x.png) and *b*\n:::\n',
      ':::figure{width="50%"}\n![a](x.png)\ncap\n:::\n',
      "![a](x.png)\n\n- ![b](y.png)\n- [ ] ![c](z.png)\n- [x] \n",
      ":::toggle\n- [ ] ![c](z.png)\n  ![d](w.png)\n:::\n",
    ];
    for (const all of [formats, formatsOf("flat")]) {
      const [first] = all;
      for (const text of corpus) {
        const read = first!.markdown.parse(text).toString();
        for (const { name, markdown } of all) expect(markdown.parse(text).toString(), `${name}: ${text}`).toBe(read);
      }
    }
  });

  test("random nested documents round-trip", () => {
    // random documents of toggles, to-dos, quotes, callouts, columns, captioned code and images round-trip
    const random = seeded(3);
    for (const { name, markdown } of formats) {
      const nodes = markdown.schema.nodes as Record<string, NodeType>;
      let n = 0;
      const text = () => markdown.schema.text(`t${n++}`);
      const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!;
      const leaf = () =>
        pick([
          () => nodes.paragraph!.create(null, text()),
          () => nodes.heading!.create({ level: 2 }, text()),
          () => nodes.checklist_item!.create({ checked: random() < 0.5 }, text()),
          () => nodes.code_block!.create({ language: "ts" }, text()),
          () => nodes.code_figure!.create(null, [nodes.code_block!.create({ language: "ts" }, text()), nodes.code_caption!.create(null, text())]),
          () => nodes.image!.create({ src: "https://e.com/a.png", alt: "a" }),
        ])();
      const block = (depth: number, inColumn: boolean): Node => {
        const r = random();
        if (depth > 3 || r < 0.35) return leaf();
        if (r < 0.6) {
          const items = Array.from({ length: 1 + Math.floor(random() * 3) }, () =>
            nodes.list_item!.create(null, [nodes.paragraph!.create(null, text()), ...(random() < 0.6 ? [block(depth + 1, inColumn)] : [])]),
          );
          return pick([nodes.bullet_list!, nodes.ordered_list!, nodes.toggle_list!]).create(null, items);
        }
        if (r < 0.72)
          return nodes.toggle_heading!.create(null, [nodes.heading!.create({ level: 2 }, text()), ...(random() < 0.7 ? [block(depth + 1, inColumn)] : [])]);
        if (r < 0.88 || inColumn)
          return pick([nodes.blockquote!, nodes.callout!]).create(null, [block(depth + 1, inColumn), ...(random() < 0.5 ? [block(depth + 1, inColumn)] : [])]);
        return nodes.column_list!.create(null, [nodes.column!.create(null, [block(depth + 1, true)]), nodes.column!.create(null, [block(depth + 1, true)])]);
      };
      // About 3,600 documents in all, spread over the orders.
      for (let round = 0; round < 3600 / formats.length; round++) {
        const blocks: Node[] = [];
        // A paragraph after each block, so two lists of one kind don't read back as one.
        for (let i = 0, count = 1 + Math.floor(random() * 3); i < count; i++) blocks.push(block(0, false), nodes.paragraph!.create(null, text()));
        const doc = nodes.doc!.create(null, blocks);
        const written = markdown.serialize(doc);
        expect(shape(markdown.parse(written)), `${name}: ${written}`).toBe(shape(doc));
      }
    }
  });
});
