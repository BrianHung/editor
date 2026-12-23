import { nodeAttr, undo, union } from "@editor-components/core";
import { pageSetup } from "./setup";
import { blockTypesOf, turnInto } from "../src/block-types";
import { apply, type Builder, collabPeers, stateOf, type Tagged, tagged } from "@editor-components/test-utils";
import { NodeSelection, TextSelection, type Transaction, EditorState, Selection, SelectionRange } from "prosemirror-state";
import { describe, expect, test, vi } from "vitest";
import { callout } from "../src/callout";
import { blockquote } from "../src/blockquote";
import { heading } from "../src/heading";
import { list } from "../src/list";
import { paragraph } from "../src/paragraph";
import { collapsibleHeading } from "../src/collapsible-heading";
import type { Node } from "prosemirror-model";
import type { Mapping } from "prosemirror-transform";

const extension = union(pageSetup(), callout());
const builders = tagged<"callout" | "checklist_item" | "code_block" | "toggle_list" | "toggle_heading" | "heading">(extension);
const { doc, p, h1, h2, ul, ol, li, quote, hr } = builders;
/** A builder the schema has. */
const has = (builder: Builder | undefined): Builder => {
  if (!builder) throw new Error("Not in the schema");
  return builder;
};
const calloutNode = has(builders.callout);
const todo = has(builders.checklist_item);
const code = has(builders.code_block);
const toggleList = has(builders.toggle_list);
const toggleHeading = has(builders.toggle_heading);
/** The "Turn into" command of the block type `id`, as a menu runs it. */
const blockType = (id: string) => {
  const type = blockTypesOf(stateOf(extension, doc(p()))).find((each) => each.id === id);
  if (!type?.turnInto) throw new Error(`No block type ${id}`);
  return type.turnInto;
};

describe("turnInto", () => {
  test("a title ending in a leaf block takes it along", () => {
    // a title whose children end with a leaf block takes the leaf along into what it becomes, and no type throws
    apply(extension, doc(ul(li(p("a<a>"), hr()))), blockType("toggle-heading-1"), doc(toggleHeading(h1("a<a>"), hr())));
    apply(extension, doc(toggleHeading(h1("a<a>"), hr())), blockType("bulleted-list"), doc(ul(li(p("a<a>"), hr()))));
    apply(extension, doc(toggleHeading(h1("a<a>"), hr())), blockType("toggle-list"), doc(toggleList(li(p("a<a>"), hr()))));
    apply(extension, doc(toggleHeading(h1("a<a>"), p("b"), hr())), blockType("numbered-list"), doc(ol(li(p("a<a>"), p("b"), hr()))));
    for (const start of [doc(ul(li(p("a<a>"), hr()))), doc(toggleHeading(h1("a<a>"), hr())), doc(ol(li(p("a<a>"), quote(p("q")), hr())))]) {
      for (const type of blockTypesOf(stateOf(extension, start))) {
        if (!type.turnInto) continue;
        let state = stateOf(extension, start);
        const answer = type.turnInto(state);
        expect(
          type.turnInto(state, (tr) => (state = state.apply(tr))),
          `${type.id} on ${start}`,
        ).toBe(answer);
        expect(state.doc.eq(start), `${type.id} on ${start}`).toBe(!answer);
      }
    }
  });

  test("the dry run says no where the run changes nothing", () => {
    // the dry run says no where the run changes nothing: a nested item numbered already, beside a to-do
    apply(extension, doc(ol(li(p("x"), ol(li(p("t<a>10"))), todo("y")))), blockType("numbered-list"), null);
  });

  test("into a list, an unwrappable range does nothing", () => {
    // into a list, a range from a nested item out to a loose block that the list can't wrap does nothing, dry run and run alike
    for (const id of ["bulleted-list", "toggle-list"]) apply(extension, doc(ul(li(p("t0"), ol(li(p("<a>t1"))))), p("t2<b>")), blockType(id), null);
    // Numbered: the nested item is numbered already, so it stays, and the paragraph is numbered beside it.
    apply(
      extension,
      doc(ul(li(p("t0"), ol(li(p("<a>t1"))))), p("t2<b>")),
      blockType("numbered-list"),
      doc(ul(li(p("t0"), ol(li(p("<a>t1"))))), ol(li(p("t2<b>")))),
    );
  });

  test("an item made its own kind takes the paragraph after", () => {
    // an item with the paragraph after it, made the item's own kind, makes the paragraph one too, in the same list
    apply(extension, doc(ul(li(p("<a>a"))), p("b<b>")), blockType("bulleted-list"), doc(ul(li(p("<a>a")), li(p("b<b>")))));
    apply(extension, doc(ol(li(p("<a>a"))), p("b<b>")), blockType("numbered-list"), doc(ol(li(p("<a>a")), li(p("b<b>")))));
    apply(extension, doc(toggleList(li(p("<a>a"))), p("b<b>")), blockType("toggle-list"), doc(toggleList(li(p("<a>a")), li(p("b<b>")))));
    apply(extension, doc(quote(p("<a>a")), p("b<b>")), blockType("quote"), doc(quote(p("<a>a"), p("b<b>"))));
    apply(extension, doc(calloutNode(p("<a>a")), p("b<b>")), blockType("callout"), doc(calloutNode(p("<a>a"), p("b<b>"))));
    // Before it too, and on both sides; a quote isn't nested in a quote.
    apply(extension, doc(p("<a>a"), ul(li(p("b"))), p("c<b>")), blockType("bulleted-list"), doc(ul(li(p("<a>a")), li(p("b")), li(p("c<b>")))));
    apply(extension, doc(p("<a>a"), quote(p("b<b>"))), blockType("quote"), doc(quote(p("<a>a"), p("b<b>"))));
    // A toggle heading is titled: the paragraph becomes one of its own, not the first's child.
    apply(extension, doc(toggleHeading(h1("<a>a")), p("b<b>")), blockType("toggle-heading-1"), doc(toggleHeading(h1("<a>a")), toggleHeading(h1("b<b>"))));
    for (const level of [1, 2, 3, 4]) {
      const h = has(builders.heading);
      apply(extension, doc(p("<a>a")), blockType(`toggle-heading-${level}`), doc(toggleHeading(h({ level }, "<a>a"))));
      apply(extension, doc(p("<a>a<b>")), blockType(`toggle-heading-${level}`), doc(toggleHeading(h({ level }, "<a>a<b>"))));
      // The block selected whole, as its handle selects it.
      const state = stateOf(extension, doc(p("a"), p("b")));
      expect(blockType(`toggle-heading-${level}`)(state.apply(state.tr.setSelection(NodeSelection.create(state.doc, 0))))).toBe(true);
    }
  });

  test("blocks in a quote above stay; following blocks join", () => {
    // blocks in a quote or callout further up stay in it, and the blocks after them join it
    apply(
      extension,
      doc(quote(calloutNode(calloutNode(h2("<a>t0"), h2("t1")), todo("t2"))), p("t3<b>")),
      blockType("quote"),
      doc(quote(calloutNode(calloutNode(h2("<a>t0"), h2("t1")), todo("t2")), p("t3<b>"))),
    );
    apply(
      extension,
      doc(calloutNode(quote(toggleHeading(h1("<a>t0")), code("t1"))), code("t2"), h2("t3<b>")),
      blockType("callout"),
      doc(calloutNode(quote(toggleHeading(h1("<a>t0")), code("t1")), code("t2"), h2("t3<b>"))),
    );
  });

  test("an item made its own kind undoes in one step", () => {
    const before = doc(ul(li(p("<a>a"), ul(li(p("a1"))))), p("b<b>"));
    let state = apply(extension, before, blockType("bulleted-list"), doc(ul(li(p("<a>a"), ul(li(p("a1")))), li(p("b<b>")))));
    undo(state, (tr) => (state = state.apply(tr)));
    expect(state.doc.eq(before)).toBe(true);
  });

  test("a toggle heading in an item isn't taken for an item", () => {
    // a toggle heading in a list item, made a quote or a callout, isn't taken for a list item: the heading leaves it for one, under the item
    for (const [id, wrap] of [
      ["quote", quote],
      ["callout", calloutNode],
    ] as const) {
      apply(extension, doc(ul(li(p("a"), toggleHeading(h1("<a>b"))))), blockType(id), doc(ul(li(p("a"), wrap(h1("<a>b"))))));
    }
  });

  test("a bulleted item becomes a top-level heading", () =>
    apply(
      extension,
      doc(ul(li(p("a")), li(p("<a>b"), ul(li(p("b1")))), li(p("c")))),
      turnInto(heading.set({ level: 1 })),
      doc(ul(li(p("a"))), h1("<a>b"), ul(li(p("b1"))), ul(li(p("c")))),
    ));

  test("a nested item becomes a heading under its parent", () =>
    apply(
      extension,
      doc(ul(li(p("a")), li(p("b"), ul(li(p("<a>b1")))), li(p("c")))),
      turnInto(heading.set({ level: 2 })),
      doc(ul(li(p("a")), li(p("b"), h2("<a>b1")), li(p("c")))),
    ));

  test("several items become headings; nested ones stay", () =>
    apply(
      extension,
      doc(ul(li(p("<a>a")), li(p("b"), ul(li(p("b1")))), li(p("c<b>")))),
      turnInto(heading.set({ level: 2 })),
      doc(h2("<a>a"), h2("b"), ul(li(p("b1"))), h2("c<b>")),
    ));

  test("an item becomes a toggle heading with its children inside", () =>
    apply(
      extension,
      doc(ul(li(p("a")), li(p("<a>b"), ul(li(p("b1")))), li(p("c")))),
      turnInto(collapsibleHeading.set({ level: 1 }), { into: "toggle_heading", children: true }),
      doc(ul(li(p("a"))), toggleHeading(h1("<a>b"), ul(li(p("b1")))), ul(li(p("c")))),
    ));

  test("a bulleted item becomes a numbered one, keeping its children", () =>
    apply(
      extension,
      doc(ul(li(p("a")), li(p("<a>b"), ul(li(p("b1")))), li(p("c")))),
      turnInto(list.toggleOrdered, { into: "ordered_list", children: true }),
      doc(ul(li(p("a"))), ol(li(p("<a>b"), ul(li(p("b1"))))), ul(li(p("c")))),
    ));

  test("a quote becomes text or a heading, leaving the quote", () => {
    apply(extension, doc(quote(p("<a>q"))), blockType("text"), doc(p("<a>q")));
    apply(extension, doc(quote(p("<a>q"))), turnInto(heading.set({ level: 1 })), doc(h1("<a>q")));
    apply(extension, doc(p("<a>q")), turnInto(blockquote.toggle, { into: "blockquote", children: true }), doc(quote(p("<a>q"))));
  });

  test("a quote in a callout is left at once", () =>
    apply(
      extension,
      doc(calloutNode(quote(p("x"), p("<a>q")), p("y"))),
      turnInto(heading.set({ level: 1 })),
      doc(calloutNode(quote(p("x"))), h1("<a>q"), calloutNode(p("y"))),
    ));

  test("an item in a quote takes its children out with it", () =>
    apply(extension, doc(quote(ul(li(p("<a>b"), ul(li(p("b1"))))))), turnInto(heading.set({ level: 1 })), doc(h1("<a>b"), ul(li(p("b1"))))));

  test("a toggle heading becomes a heading with its body", () =>
    apply(extension, doc(toggleHeading(h1("<a>h"), p("x"))), turnInto(heading.set({ level: 2 })), doc(h2("<a>h"), p("x"))));

  test("a heading becomes a bulleted item", () =>
    apply(extension, doc(h1("<a>h")), turnInto(list.toggleBullet, { into: "bullet_list", children: true }), doc(ul(li(p("<a>h"))))));

  test("a block in no wrapper is up to the command", () => {
    apply(extension, doc(p("<a>t")), turnInto(paragraph.set), null);
    apply(extension, doc(p("<a>t")), turnInto(heading.set({ level: 1 })), doc(h1("<a>t")));
  });

  test("a quote under a bulleted item becomes a list", () =>
    apply(
      extension,
      doc(ul(li(p("a"), quote(p("<a>q"))))),
      turnInto(list.toggleBullet, { into: "bullet_list", children: true }),
      doc(ul(li(p("a"), ul(li(p("<a>q")))))),
    ));

  test("a quote under a numbered item becomes a numbered list", () =>
    apply(
      extension,
      doc(ol(li(p("a")), li(p("b"), quote(p("<a>q"))), li(p("c")))),
      turnInto(list.toggleOrdered, { into: "ordered_list", children: true }),
      doc(ol(li(p("a")), li(p("b"), ol(li(p("<a>q")))), li(p("c")))),
    ));

  test("where the command no longer applies, it only leaves", () => {
    apply(
      extension,
      doc(quote(p("<a>q"))),
      turnInto(() => false),
      doc(p("<a>q")),
    );
    apply(extension, doc(quote(h1("<a>q"))), blockType("heading-1"), doc(h1("<a>q")));
    apply(extension, doc(quote(todo("<a>x"))), blockType("to-do-list"), doc(todo("<a>x")));
    apply(extension, doc(calloutNode(todo("<a>x"))), blockType("to-do-list"), doc(todo("<a>x")));
    apply(extension, doc(quote(code("<a>x"))), blockType("code"), doc(code("<a>x")));
  });

  test("a paragraph in no wrapper turned into Text has nothing to do", () => apply(extension, doc(p("<a>t")), blockType("text"), null));

  test("an item's other blocks go inside the new item", () => {
    apply(extension, doc(ul(li(p("<a>a"), p("x")))), blockType("numbered-list"), doc(ol(li(p("<a>a"), p("x")))));
    apply(extension, doc(ul(li(p("<a>a"), p("x")))), blockType("toggle-list"), doc(toggleList(li(p("<a>a"), p("x")))));
    apply(extension, doc(toggleList(li(p("<a>a"), p("body")))), blockType("bulleted-list"), doc(ul(li(p("<a>a"), p("body")))));
    apply(extension, doc(toggleHeading(h1("<a>h"), p("x"), p("y"))), blockType("bulleted-list"), doc(ul(li(p("<a>h"), p("x"), p("y")))));
  });

  test("selected items each keep their own children", () =>
    apply(
      extension,
      doc(ul(li(p("<a>a"), p("a2")), li(p("b<b>"), p("b2")))),
      blockType("numbered-list"),
      doc(ol(li(p("<a>a"), p("a2")), li(p("b<b>"), p("b2")))),
    ));

  test("items turned into another list keep their ids", () => {
    // items turned into another list stay where they are, their list changed around them, so their ids are kept
    const withIds = union(extension, nodeAttr.of({ type: "list_item", attr: "id", default: null, toDOM: "data-id" }));
    const { doc, p, ul, ol, li } = tagged(withIds);
    const item = (id: string, ...content: Tagged[]) => li({ id }, ...content);
    const turned = apply(
      withIds,
      doc(ul(item("a", p("a")), item("b", p("<a>b"), ul(item("b1", p("b1")))), item("c", p("c<b>")), item("d", p("d")))),
      turnInto(list.toggleOrdered, { into: "ordered_list", children: true }),
      doc(ul(item("a", p("a"))), ol(item("b", p("<a>b"), ul(item("b1", p("b1")))), item("c", p("c<b>"))), ul(item("d", p("d")))),
    );
    // One undo step puts the one list back.
    let state = turned;
    undo(state, (tr) => (state = state.apply(tr)));
    expect(state.doc.childCount).toBe(1);
  });

  test("blocks of a quote turned into a list are an item each", () =>
    apply(extension, doc(quote(p("<a>a"), p("b<b>"))), blockType("bulleted-list"), doc(ul(li(p("<a>a")), li(p("b<b>"))))));

  test("an item and a loose paragraph become one list", () => {
    // an item and a paragraph in no list, turned into another list, become one list; the paragraph isn't left out
    apply(extension, doc(ul(li(p("<a>a"))), p("b<b>")), blockType("numbered-list"), doc(ol(li(p("<a>a")), li(p("b<b>")))));
    apply(extension, doc(p("<a>a"), ul(li(p("b<b>")))), blockType("numbered-list"), doc(ol(li(p("<a>a")), li(p("b<b>")))));
    apply(extension, doc(ul(li(p("<a>a"))), p("b"), ul(li(p("c<b>")))), blockType("toggle-list"), doc(toggleList(li(p("<a>a")), li(p("b")), li(p("c<b>")))));
  });

  test("an item and a paragraph made a list undo in one step", () => {
    const before = doc(ul(li(p("<a>a"), ul(li(p("a1"))))), p("b<b>"));
    let state = apply(extension, before, blockType("numbered-list"), doc(ol(li(p("<a>a"), ul(li(p("a1")))), li(p("b<b>")))));
    undo(state, (tr) => (state = state.apply(tr)));
    expect(state.doc.eq(before)).toBe(true);
  });

  test("random turn-intos undo to the document; dry runs agree", () => {
    // random selections turned into each block type, then undone, give back the document; the dry run agrees with the run
    const start = doc(
      ul(li(p("a"), ul(li(p("a1")))), li(p("b"))),
      p("c"),
      ol(li(p("d"))),
      quote(p("e"), p("f")),
      h1("g"),
      toggleList(li(p("h"), p("h1"))),
      calloutNode(p("i")),
      p("j"),
    );
    const ids = blockTypesOf(stateOf(extension, doc(p()))).flatMap((each) => (each.turnInto ? [each.id] : []));
    const positions: number[] = [];
    start.descendants((node, pos) => {
      if (node.isTextblock) positions.push(pos + 1);
    });
    let seed = 11;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let round = 0; round < 300; round++) {
      const a = positions[random(positions.length)]!;
      const b = positions[random(positions.length)]!;
      let state = stateOf(extension, start);
      state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, Math.min(a, b), Math.max(a, b))));
      const id = ids[random(ids.length)]!;
      const command = blockType(id);
      const answer = command(state);
      const ran = command(state, (tr) => (state = state.apply(tr)));
      expect(ran, `${id} from ${a} to ${b}`).toBe(answer);
      if (!ran) continue;
      expect(state.doc.textBetween(0, state.doc.content.size, "|"), `${id} from ${a} to ${b} keeps every block`).toBe(
        start.textBetween(0, start.content.size, "|"),
      );
      undo(state, (tr) => (state = state.apply(tr)));
      expect(state.doc.toString(), `${id} from ${a} to ${b}, undone`).toBe(start.toString());
    }
  });

  test("peer typing survives an item and paragraph becoming a list", () => {
    // a peer typing in the paragraph while an item and it become a numbered list keeps the typing, in the list
    const {
      peers: [a, b],
      sync,
    } = collabPeers("<ul><li><p>a</p></li></ul><p>b</p>", { a: extension, b: extension });
    a!.edit((state) => {
      let made: Transaction | undefined;
      const selected = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3, state.doc.content.size - 1)));
      blockType("numbered-list")(selected, (tr) => void (made = tr));
      return made!;
    });
    b!.edit((state) => state.tr.insertText("!", state.doc.content.size - 1));
    sync();
    expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
    expect(a!.state.doc.toString()).toBe('doc(ordered_list(list_item(paragraph("a")), list_item(paragraph("b!"))))');
  });

  test("one undo puts the item back", () => {
    const before = doc(ul(li(p("a")), li(p("<a>b"), ul(li(p("b1")))), li(p("c"))));
    const turned = apply(extension, before, turnInto(heading.set({ level: 1 })), doc(ul(li(p("a"))), h1("<a>b"), ul(li(p("b1"))), ul(li(p("c")))));
    let state = turned;
    undo(state, (tr) => (state = state.apply(tr)));
    expect(state.doc.eq(before)).toBe(true);
  });
});

describe("turnInto keeps an item at its level and its block's id", () => {
  const flat = union(pageSetup({ lists: "flat" }), callout());
  const f = tagged<"list" | "blockquote" | "code_figure" | "code_caption" | "code_block" | "heading" | "toggle_heading">(flat);
  const list = has(f.list);
  const flatQuote = has(f.blockquote);
  const bullet = (...content: Tagged[]) => list({ kind: "bullet" }, ...content);
  const flatType = (id: string) => blockTypesOf(stateOf(flat, f.doc(f.p()))).find((each) => each.id === id)!.turnInto!;
  // A nested bullet between two others, under the item "a".
  const nested = (b: Tagged) => doc(ul(li(p("a"), ul(li(p("p")), b, li(p("n"))))));
  const flatNested = (b: Tagged) => f.doc(bullet(f.p("a"), bullet(f.p("p")), b, bullet(f.p("n"))));

  test("a nested item made its own kind stays the same", () => {
    // a nested item made the kind it is already stays as it is, in nested and flat lists
    apply(extension, nested(li(p("<a>b"))), blockType("bulleted-list"), null);
    apply(extension, doc(ul(li(p("a"), ol(li(p("<a>b")))))), blockType("numbered-list"), null);
    apply(extension, doc(ul(li(p("a"), toggleList(li(p("<a>b")))))), blockType("toggle-list"), null);
    apply(extension, doc(quote(p("<a>q"))), blockType("quote"), null);
    apply(extension, doc(calloutNode(p("<a>q"))), blockType("callout"), null);
    apply(flat, flatNested(bullet(f.p("<a>b"))), flatType("bulleted-list"), null);
    for (const kind of ["ordered", "task", "toggle"] as const) {
      const id = { ordered: "numbered-list", task: "to-do-list", toggle: "toggle-list" }[kind];
      apply(flat, f.doc(bullet(f.p("a"), list({ kind }, f.p("<a>b")))), flatType(id), null);
    }
  });

  test("flat items keep children; quoted items leave the quote", () => {
    // flat items made another kind keep their children as they are, and a quote holding items isn't taken into a list: its text leaves it, as from any quote
    apply(flat, f.doc(bullet(f.p("<a>a"), f.p("b<b>"))), flatType("numbered-list"), f.doc(list({ kind: "ordered" }, f.p("<a>a"), f.p("b<b>"))));
    apply(
      flat,
      f.doc(flatQuote(f.p("<a>q"), bullet(f.p("a"))), bullet(f.p("b<b>"))),
      flatType("numbered-list"),
      f.doc(list({ kind: "ordered" }, f.p("<a>q")), flatQuote(list({ kind: "ordered" }, f.p("a"))), list({ kind: "ordered" }, f.p("b<b>"))),
    );
  });

  test("a nested item made another kind keeps its level", () => {
    // a nested item made another kind of item stays at its level, between its neighbours
    apply(extension, nested(li(p("<a>b"))), blockType("numbered-list"), doc(ul(li(p("a"), ul(li(p("p"))), ol(li(p("<a>b"))), ul(li(p("n")))))));
    for (const kind of ["ordered", "task", "toggle"] as const) {
      const id = { ordered: "numbered-list", task: "to-do-list", toggle: "toggle-list" }[kind];
      apply(flat, flatNested(bullet(f.p("<a>b"))), flatType(id), flatNested(list({ kind }, f.p("<a>b"))));
    }
  });

  test("a block keeps its id through every kind", () => {
    // a block keeps its id through every kind it can become, wrapped in a quote or callout too; lines made one keep the first's
    const ids = nodeAttr.of({ type: (type) => type.isTextblock, attr: "id", default: null });
    for (const [name, base] of [
      ["nested", union(extension, ids)],
      ["flat", union(flat, ids)],
    ] as const) {
      const { doc, p, h1, quote, checklist_item: todo } = tagged<"checklist_item">(base);
      const starts = [doc(p({ id: "x" }, "<a>a")), doc(h1({ id: "x" }, "<a>a")), doc(quote(p({ id: "x" }, "<a>a")))];
      if (todo) starts.push(doc(todo({ id: "x" }, "<a>a")));
      for (const start of starts)
        for (const type of blockTypesOf(stateOf(base, start))) {
          if (!type.turnInto) continue;
          let state = stateOf(base, start);
          type.turnInto(state, (tr) => (state = state.apply(tr)));
          let id: unknown = null;
          state.doc.descendants((node) => void (node.isTextblock && (id = node.attrs.id)));
          expect(id, `${name}: ${start} made ${type.id}`).toBe("x");
        }
      let state = stateOf(base, doc(p({ id: "x" }, "<a>a"), p({ id: "y" }, "b<b>")));
      blockTypesOf(state).find((type) => type.id === "code")!.turnInto!(state, (tr) => (state = state.apply(tr)));
      expect(state.doc.firstChild!.attrs.id, name).toBe("x");
    }
  });
});

describe("dry runs", () => {
  /** A selection of whole blocks, as a block selection is: neither text, node nor all. */
  class Blocks extends Selection {
    constructor(doc: Node, from: number, to: number) {
      super(doc.resolve(from), doc.resolve(to), [new SelectionRange(doc.resolve(from), doc.resolve(to))]);
    }
    map(doc: Node, mapping: Mapping): Selection {
      return new Blocks(doc, mapping.map(this.from), mapping.map(this.to));
    }
    eq(other: Selection) {
      return other instanceof Blocks && other.from === this.from && other.to === this.to;
    }
    toJSON() {
      return { type: "blocks", from: this.from, to: this.to };
    }
  }

  const extension = pageSetup();
  const { doc, p } = tagged(extension);

  test("turnInto asked without dispatch makes no state", () => {
    const base = stateOf(extension, doc(p("one"), p("two")));
    const state = base.apply(base.tr.setSelection(new Blocks(base.doc, 0, base.doc.content.size)));
    const apply = vi.spyOn(EditorState.prototype, "apply");
    const answer = turnInto(list.toggleBullet, { into: "bullet_list", children: true })(state);
    expect(answer).toBe(true);
    expect(apply).not.toHaveBeenCalled();
  });
});
