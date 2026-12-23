import { union, createState } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, describe, expect, test } from "vitest";
import { typography } from "../src/typography";
import { pageSetup } from "./setup";
import { markdownOf, streamMarkdown } from "@editor-components/markdown";
import type { Node, Schema } from "prosemirror-model";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (content: Parameters<typeof setup>[1] = ({ doc, p }) => doc(p())) => (current = setup(union(pageSetup(), typography()), content));

describe("Markdown as you type", () => {
  test("~text~ strikes; arrows and signs replace their pairs", () => {
    // ~text~ strikes, and arrows and signs replace their pairs, leaving --- for a divider
    const { doc, type, select } = page();
    select(1);
    type("~gone~ a->b <- 1>=0 x!=y a--b");
    expect(doc()).toBe('doc(paragraph(strike("gone"), " a→b ← 1≥0 x≠y a—b"))');
    const divider = page();
    divider.select(1);
    divider.type("---");
    expect(divider.doc()).toBe("doc(horizontal_rule, paragraph)");
  });
});

describe("Markdown in linear time", () => {
  const markdown = markdownOf(createState(pageSetup()));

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

  test("reading toggles with to-dos is linear and lossless", slow, () => {
    // reading toggles holding to-dos takes time linear in their number, and keeps every toggle
    const toggles = (n: number) => Array.from({ length: n }, (_, i) => `::::toggle\n- t${i}\n\n  - [ ] d${i}\n\n::::\n`).join("\n");
    expect(markdown.parse(toggles(4000)).childCount).toBe(4000);
    expect(growth((n) => markdown.parse(toggles(n)), 2000)).toBeLessThan(8);
  });
});

const state = createState(pageSetup());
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
  test("toggles with a to-do inside read as written", () => {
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

describe("nested numbers in Markdown", () => {
  // CommonMark: an ordered list interrupts a paragraph only when it starts at 1, so `- a\n  3. b`
  // reads `3. b` as more of `a`'s text.
  test("a flat list's nested numbers from 3 survive Markdown", () => {
    const state = createState(pageSetup({ lists: "flat" }));
    const s = state.schema;
    const P = (t: string) => s.node("paragraph", null, s.text(t));
    const doc = s.node("doc", null, [s.node("list", { kind: "bullet" }, [P("a"), s.node("list", { kind: "ordered", order: 3 }, [P("b")])])]);
    const md = markdownOf(state);
    expect(md.parse(md.serialize(doc)).toString()).toBe(doc.toString());
  });

  test("a nested numbered list from 3 survives Markdown", () => {
    const state = createState(pageSetup());
    const s = state.schema;
    const P = (t: string) => s.node("paragraph", null, s.text(t));
    const li = (...c: Node[]) => s.node("list_item", null, c);
    const doc = s.node("doc", null, [s.node("bullet_list", null, [li(P("a"), s.node("ordered_list", { order: 3 }, [li(P("b"))]))])]);
    const md = markdownOf(state);
    expect(md.parse(md.serialize(doc)).toString()).toBe(doc.toString());
  });
});

describe("streamed flat lists", () => {
  // The flat-list rule drops markdown-it's list tokens, so the stream's `blockLines` sees each item as
  // a top-level block and settles it alone: a run of numbers read an item at a time loses its restart.

  const md = markdownOf(createState(pageSetup({ lists: "flat" })));
  const text = "1. a\n2. b\n\n\n1) c\n\nz\n";

  test("a streamed restarted flat list reads as the whole text", () => {
    const stream = streamMarkdown(md);
    for (const char of text) stream.push(char);
    const orders = (doc: typeof stream.doc) => doc.content.content.map((node) => node.attrs.order ?? null);
    expect(orders(stream.doc)).toEqual(orders(md.parse(text)));
  });

  test("streamed flat items keep their nodes when the stream is done", () => {
    const stream = streamMarkdown(md);
    for (const char of "1. one\n2. two\n\nend\n") stream.push(char);
    const before = stream.doc.child(1);
    expect(stream.done().child(1)).toBe(before);
  });
});
