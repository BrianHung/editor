import { basicSetup } from "@editor-components/basic";
import { flatListSetup } from "@editor-components/test-utils/flat-list-setup";
import { createState, undo, union } from "@editor-components/core";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { callout } from "@editor-components/extensions/callout";
import type { Node, Schema } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { describe, expect, test } from "vitest";
import { columns } from "../src";

const extension = union(basicSetup(), callout(), columns());
const base = createState(extension);
const { schema } = base;
const nodes = schema.nodes as Record<string, NonNullable<Schema["nodes"][string]>>;
const types = blockTypesOf(base).filter((type) => type.turnInto);
const turn = (id: string) => types.find((type) => type.id === id)!.turnInto!;

/** `doc` with `from` to `to` selected, as an editor's state. */
const stateOf = (doc: Node, from: number, to: number) => {
  const state = EditorState.create({ schema, doc, plugins: base.plugins });
  return state.apply(state.tr.setSelection(TextSelection.create(doc, from, to)));
};

/** The names of the nodes around each textblock, by its text. */
function ancestors(doc: Node): Map<string, string[]> {
  const out = new Map<string, string[]>();
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const $pos = doc.resolve(pos + 1);
    out.set(
      node.textContent,
      Array.from({ length: $pos.depth - 1 }, (_, i) => $pos.node(i + 1).type.name),
    );
    return false;
  });
  return out;
}

const rows = (doc: Node) => {
  let count = 0;
  doc.descendants((node) => void (node.type === nodes.column_list && count++));
  return count;
};

describe("turnInto with quotes, callouts and columns", () => {
  const t = (s: string) => schema.text(s);
  const p = (s: string) => nodes.paragraph!.create(null, t(s));
  const h = (s: string) => nodes.heading!.create({ level: 2 }, t(s));
  const code = (s: string) => nodes.code_block!.create(null, t(s));
  const todo = (s: string) => nodes.checklist_item!.create(null, t(s));
  const li = (...c: Node[]) => nodes.list_item!.create(null, c);
  const make =
    (type: string) =>
    (...c: Node[]) =>
      nodes[type]!.create(null, c);
  const [doc, ul, ol, quote, calloutNode, row, column] = ["doc", "bullet_list", "ordered_list", "blockquote", "callout", "column_list", "column"].map(make);

  test("Turn into joins following blocks into a quote or callout", () => {
    // blocks under a quote or callout, past an item or a column, stay in it; the blocks after them join it
    for (const [before, from, to, id, after] of [
      [doc!(quote!(ul!(li(p("t0"), ul!(li(p("t1")), li(p("t2")))), li(p("t3")))), todo("t4")), 12, 32, "quote", "blockquote(bullet_list"],
      [doc!(calloutNode!(row!(column!(calloutNode!(code("t0"), todo("t1"))), column!(h("t2")))), p("t3")), 7, 24, "callout", "callout(column_list"],
      [doc!(calloutNode!(ol!(li(p("t0"), quote!(p("t1"))), li(p("t2")))), code("t3")), 5, 24, "callout", "callout(ordered_list"],
    ] as const) {
      let state = stateOf(before, from, to);
      expect(
        turn(id)(state, (tr) => (state = state.apply(tr))),
        `${before}`,
      ).toBe(true);
      // The wrapper is whole, with the block after it as its last child.
      expect(state.doc.childCount).toBe(1);
      expect(state.doc.toString().startsWith(`doc(${after}`), `${state.doc}`).toBe(true);
      expect(state.doc.firstChild!.firstChild!.eq(before.firstChild!.firstChild!)).toBe(true);
      expect(state.doc.firstChild!.lastChild!.eq(before.lastChild!)).toBe(true);
    }
  });

  test("a mixed Quote or Callout wraps only the selected blocks", () => {
    // a mixed Quote or Callout puts every selected block in one, each stretch where it is, and moves nothing it didn't select
    const h1 = (s: string) => nodes.heading!.create({ level: 1 }, t(s));
    for (const [name, before, from, to, id] of [
      [
        "S1",
        doc!(
          ul!(li(p("t0"), quote!(row!(column!(todo("t1")), column!(p("t2"), h1("t3"))), code("t4")))),
          todo("t5"),
          quote!(calloutNode!(todo("t6")), code("t7")),
        ),
        22,
        46,
        "callout",
      ],
      ["KQ2", doc!(ol!(li(p("t0"), ol!(li(p("t1"), quote!(h("t2"))), li(p("t3"))))), todo("t4")), 11, 31, "quote"],
    ] as const) {
      let state = stateOf(before, from, to);
      const chosen = new Set<string>();
      before.nodesBetween(from, to, (node) => void (node.isTextblock && chosen.add(node.textContent)));
      expect(
        turn(id)(state, (tr) => (state = state.apply(tr))),
        name,
      ).toBe(true);
      const was = ancestors(before);
      const is = ancestors(state.doc);
      const wrapper = id === "quote" ? "blockquote" : id;
      for (const text of chosen) expect(is.get(text), `${name}: ${text} in ${state.doc}`).toContain(wrapper);
      for (const [text, chain] of was) if (!chosen.has(text)) expect(is.get(text), `${name}: ${text} in ${state.doc}`).toEqual(chain);
    }
  });

  test("Quote or Callout across columns wraps each column", () => {
    // Quote or Callout over blocks in two columns quotes each in its column, and refuses where they are all quoted
    const th = (...c: Node[]) => nodes.toggle_heading!.create(null, c);
    const h1 = (s: string) => nodes.heading!.create({ level: 1 }, t(s));
    let state = stateOf(doc!(row!(column!(th(h1("t0"), code("t1"))), column!(th(h1("t2"))))), 8, 17);
    expect(turn("quote")(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(state.doc.toString()).toBe('doc(column_list(column(toggle_heading(heading("t0"), code_block("t1"))), column(blockquote(heading("t2")))))');
    state = stateOf(doc!(row!(column!(p("t0")), column!(h("t1")))), 3, 10);
    expect(turn("callout")(state, (tr) => (state = state.apply(tr)))).toBe(true);
    expect(state.doc.toString()).toBe('doc(column_list(column(callout(paragraph("t0"))), column(callout(heading("t1")))))');
    const quoted = doc!(row!(column!(ul!(li(p("t0"), p("t1")))), column!(quote!(p("t2")))));
    expect(turn("quote")(stateOf(quoted, 9, 19))).toBe(false);
  });

  test("random selections over columns keep rows and undo cleanly", () => {
    // random selections over columns: no throw, the dry run agrees, the rows and the blocks already of the kind stay, and one undo gives back the document
    let seed = 5;
    const random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)]!;
    let n = 0;
    const leaf = () => pick([p, h, todo, code])(`t${n++}`);
    const block = (depth: number, inColumn: boolean): Node => {
      const r = random();
      if (depth > 2 || r < 0.3) return leaf();
      if (r < 0.6) {
        const items = Array.from({ length: 1 + Math.floor(random() * 3) }, () => li(p(`t${n++}`), ...(random() < 0.5 ? [block(depth + 1, inColumn)] : [])));
        return pick([ul!, ol!])(...items);
      }
      if (r < 0.72 && !inColumn)
        return row!(column!(block(depth + 1, true)), column!(block(depth + 1, true), ...(random() < 0.5 ? [block(depth + 1, true)] : [])));
      return pick([quote!, calloutNode!])(block(depth + 1, inColumn), ...(random() < 0.6 ? [block(depth + 1, inColumn)] : []));
    };
    const into = { quote: "blockquote", callout: "callout", "bulleted-list": "bullet_list", "numbered-list": "ordered_list" } as const;
    for (let round = 0; round < 600; round++) {
      n = 0;
      const before = doc!(...Array.from({ length: 1 + Math.floor(random() * 4) }, () => block(0, false)));
      const positions: number[] = [];
      before.descendants((node, pos) => {
        if (node.isTextblock) for (let i = 0; i <= node.content.size; i++) positions.push(pos + 1 + i);
      });
      const a = pick(positions);
      const b = random() < 0.3 ? a : pick(positions);
      const start = stateOf(before, Math.min(a, b), Math.max(a, b));
      const chosen = new Set<string>();
      before.nodesBetween(start.selection.from, start.selection.to, (node) => void (node.isTextblock && chosen.add(node.textContent)));
      const was = ancestors(before);
      for (const [id, name] of Object.entries(into)) {
        const where = `${id} on ${before} from ${start.selection.from} to ${start.selection.to}`;
        let state = start;
        const answer = turn(id)(state);
        expect(
          turn(id)(state, (tr) => (state = state.apply(tr))),
          where,
        ).toBe(answer);
        if (!answer) continue;
        state.doc.check();
        expect(rows(state.doc), `${where}: ${state.doc}`).toBe(rows(before));
        const is = ancestors(state.doc);
        const inInto = [...chosen].map((text) => was.get(text)!.includes(name));
        // A selection with blocks of the kind and others: those of the kind stay of it.
        if (name === "blockquote" || name === "callout") {
          if (inInto.some(Boolean) && !inInto.every(Boolean)) {
            for (const text of chosen) if (was.get(text)!.includes(name)) expect(is.get(text), `${where}: ${state.doc}`).toContain(name);
          }
        }
        undo(state, (tr) => (state = state.apply(tr)));
        expect(state.doc.eq(before), `${where}, undone`).toBe(true);
      }
    }
  });

  test("flat lists across two columns make items in place", () => {
    // with flat lists, a list across two columns makes each column's block an item where it is
    const flat = union(flatListSetup(), callout(), columns());
    const start = createState(flat);
    const types = blockTypesOf(start).filter((type) => type.turnInto);
    const n = start.schema.nodes as Record<string, NonNullable<Schema["nodes"][string]>>;
    const para = (text: string) => n.paragraph!.create(null, start.schema.text(text));
    const before = n.doc!.create(null, [n.column_list!.create(null, [n.column!.create(null, [para("t0")]), n.column!.create(null, [para("t1")])])]);
    for (const [id, kind] of [
      ["bulleted-list", "bullet"],
      ["numbered-list", "ordered"],
      ["to-do-list", "task"],
      ["toggle-list", "toggle"],
    ] as const) {
      const type = types.find((each) => each.id === id);
      if (!type) throw new Error(`No block type ${id}`);
      let state = EditorState.create({ schema: start.schema, doc: before, plugins: start.plugins });
      state = state.apply(state.tr.setSelection(TextSelection.create(before, 3, 10)));
      expect(type.turnInto!(state), id).toBe(true);
      type.turnInto!(state, (tr) => (state = state.apply(tr)));
      const lists: string[] = [];
      state.doc.descendants((node) => void (node.type === n.list && lists.push(node.attrs.kind)));
      expect(lists, `${id}: ${state.doc}`).toEqual([kind, kind]);
      expect(state.doc.firstChild!.type, id).toBe(n.column_list);
    }
  });
});
