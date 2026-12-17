import * as A from "@automerge/automerge";
import { basicSchemaAdapter as adapter, pmDocFromSpans, pmNodeToSpans } from "@automerge/prosemirror";
import type { Node } from "prosemirror-model";
import { expect, test } from "vitest";
import { editorPosAt, textIndexAt } from "../src/automerge-positions";

const path = ["text"];
type Text = { text: string };
const { schema } = adapter;
const p = (text = "") => schema.node("paragraph", null, text ? [schema.text(text)] : []);
const item = (...content: Node[]) => schema.node("list_item", null, content);

function from(...blocks: Node[]) {
  return A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, path, pmNodeToSpans(adapter, schema.node("doc", null, blocks))));
}

/** The editor document `doc`'s text renders as, and a cursor's position in it. */
function render(doc: A.Doc<Text>) {
  const spans = A.spans(doc, path);
  return { pm: pmDocFromSpans(adapter, spans), at: (cursor: A.Cursor) => editorPosAt(adapter, spans, A.getCursorPosition(doc, path, cursor)) };
}

/** Automerge cursors at the ends of `from`..`to` in the editor document of `doc`. */
function anchor(doc: A.Doc<Text>, from: number, to: number) {
  const spans = A.spans(doc, path);
  return [A.getCursor(doc, path, textIndexAt(adapter, spans, from)), A.getCursor(doc, path, textIndexAt(adapter, spans, to))] as const;
}

test("every place text can go maps to an index and back", () => {
  const doc = from(
    schema.node("heading", { level: 2 }, [schema.text("Title")]),
    p("one"),
    p(),
    schema.node("bullet_list", null, [item(p("a")), item(p("b"), schema.node("bullet_list", null, [item(p("deep"))]))]),
    schema.node("blockquote", null, [p("quote")]),
    schema.node("horizontal_rule"),
    schema.node("code_block", null, [schema.text("x = 1")]),
  );
  const spans = A.spans(doc, path);
  const pm = pmDocFromSpans(adapter, spans);
  const places: number[] = [];
  pm.descendants((node, pos) => {
    if (node.inlineContent) for (let at = pos + 1; at <= pos + 1 + node.content.size; at++) places.push(at);
  });
  expect(places.length).toBeGreaterThan(20);
  for (const pos of places) expect(editorPosAt(adapter, spans, textIndexAt(adapter, spans, pos))).toBe(pos);
});

test("text before the first block marker is the first paragraph's", () => {
  const doc = A.change(A.from<Text>({ text: "" }), (d) => {
    A.splice(d, path, 0, 0, "abcd");
    A.splitBlock(d, path, 2, { type: "paragraph", parents: [], attrs: {} });
  });
  const spans = A.spans(doc, path);
  expect(pmDocFromSpans(adapter, spans).textBetween(1, 3)).toBe("ab");
  expect([0, 1, 2].map((i) => editorPosAt(adapter, spans, i))).toEqual([1, 2, 3]);
  expect([3, 4, 5, 6].map((i) => editorPosAt(adapter, spans, i))).toEqual([5, 6, 7, 7]);
  expect([1, 3, 5, 7].map((pos) => textIndexAt(adapter, spans, pos))).toEqual([0, 2, 3, 5]);
});

test("index 0 lands inside a leading block, not before it", () => {
  const spans = A.spans(from(schema.node("blockquote", null, [p("q")])), path);
  expect(editorPosAt(adapter, spans, 0)).toBe(2);
  expect(textIndexAt(adapter, spans, 0)).toBe(0);
});

/** The index into `doc`'s text at editor position `pos`, to make edits by what the editor shows. */
const at = (doc: A.Doc<Text>, pos: number) => textIndexAt(adapter, A.spans(doc, path), pos);

test("a remote cursor follows its text through concurrent edits", () => {
  // <p>Hello world</p><p>tail</p>: "world" at 7..12, "tail" at 14..18.
  const base = from(p("Hello world"), p("tail"));
  const [caret] = anchor(base, 7, 7);
  expect(render(base).pm.textBetween(7, 12)).toBe("world");

  const ada = A.change(A.clone(base), (d) => A.splice(d, path, at(base, 1), 0, "Oh, "));
  const bob = A.change(A.clone(base), (d) => {
    // Text deleted after the caret, then a new list item and paragraph before it.
    A.splice(d, path, at(base, 14), 2);
    A.splitBlock(d, path, at(base, 1), { type: "unordered-list-item", parents: [], attrs: {} });
    A.splice(d, path, at(base, 1), 0, "Intro");
  });
  for (const merged of [A.merge(A.clone(ada), bob), A.merge(A.clone(bob), ada)]) {
    const { pm, at: place } = render(merged);
    const pos = place(caret);
    expect(pm.textBetween(pos, pos + 5)).toBe("world");
    expect(pm.resolve(pos).parent.textContent).toBe("Oh, Hello world");
    expect(pm.child(0).type.name).toBe("paragraph");
    expect(pm.textContent).toBe("IntroOh, Hello worldil");
  }
});

test("comment cursors span their text after concurrent edits", () => {
  // a comment's ends, kept as cursors, still span its text after concurrent edits in and around it
  // <p>The quick brown fox</p>: "quick brown" at 5..16.
  const base = from(p("The quick brown fox"), p("jumps"));
  const [start, end] = anchor(base, 5, 16);
  expect(render(base).pm.textBetween(5, 16)).toBe("quick brown");

  const ada = A.change(A.clone(base), (d) => {
    A.splice(d, path, at(base, 10), 0, "ish"); // inside the range, after "quick"
    A.splice(d, path, at(base, 1), 4); // before it: "The "
  });
  const bob = A.change(A.clone(base), (d) => {
    A.splice(d, path, at(base, 20), 0, "es"); // after it: "foxes"
    A.splitBlock(d, path, at(base, 0), { type: "heading", parents: [], attrs: { level: 1 } });
  });
  const { pm, at: place } = render(A.merge(ada, bob));
  expect(pm.textBetween(place(start), place(end))).toBe("quickish brown");
  expect(pm.textContent).toBe("quickish brown foxesjumps");
});

test("a comment whose text is deleted elsewhere collapses", () => {
  // a comment whose text is deleted elsewhere collapses rather than spanning its neighbours
  // <p>keep gone keep</p>: "gone" at 6..10.
  const base = from(p("keep gone keep"));
  const [start, end] = anchor(base, 6, 10);
  expect(render(base).pm.textBetween(6, 10)).toBe("gone");
  const merged = A.merge(
    A.change(A.clone(base), (d) => A.splice(d, path, at(base, 6), 5)),
    A.change(A.clone(base), (d) => A.splice(d, path, at(base, 1), 0, ">")),
  );
  const { pm, at: place } = render(merged);
  expect(pm.textContent).toBe(">keep keep");
  expect(place(start)).toBe(place(end));
  expect(pm.textBetween(place(start), place(start) + 4)).toBe("keep");
});
