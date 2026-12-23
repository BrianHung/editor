import { stateOf } from "@editor-components/test-utils";
// @vitest-environment jsdom
import { createState, setBlockType, union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { basicSetup } from "@editor-components/basic";
import type { EditorState, Transaction } from "prosemirror-state";
import { expect, test } from "vitest";
import { blockIds } from "../src";

let n = 0;
const extension = union(basicSetup(), blockIds({ generateId: () => `new${++n}` }));
const load = (html: string) => createState(extension, { content: html });
const apply = (state: EditorState, tr: Transaction) => state.applyTransaction(tr).state;
const ids = (state: EditorState) => {
  const out: unknown[] = [];
  state.doc.descendants((node) => {
    if (node.isBlock) out.push(node.attrs.id);
  });
  return out;
};

test("loaded ids are kept and survive a block type change", () => {
  // ids in a loaded document are kept, written back, and survive a change of block type
  let state = load('<p data-block-id="a">One</p><p data-block-id="b">Two</p>');
  expect(ids(state)).toEqual(["a", "b"]);
  expect(htmlOf(state.doc)).toContain('data-block-id="a"');
  expect(blockIds.blockOf(state, "b")?.pos).toBe(5);
  expect(blockIds.at(state, 7)).toBe("b");

  state = apply(state, state.tr.insertText("!", 4));
  setBlockType("heading", { level: 2 })(state, (tr) => (state = apply(state, tr)));
  expect(state.doc.firstChild?.type.name).toBe("heading");
  expect(ids(state)).toEqual(["a", "b"]);
});

test("a split keeps the id first and gives the rest a new one", () => {
  let state = load('<p data-block-id="a">Hello world</p>');
  state = apply(state, state.tr.split(6));
  const [first, second] = ids(state);
  expect(first).toBe("a");
  expect(second).toMatch(/^new/);
});

test("Return at a block's start keeps its id on its text", () => {
  // Return at the start of a block keeps its id on its text, and the empty line above gets a new one
  let state = load('<p data-block-id="a">Hello</p>');
  state = apply(state, state.tr.split(1));
  expect(blockIds.blockOf(state, "a")?.node.textContent).toBe("Hello");
  expect(ids(state)[0]).toMatch(/^new/);
});

test("a pasted copy of a block gets a new id", () => {
  // a pasted copy of a block gets a new id, wherever it lands, and the original keeps its own
  let state = load('<p data-block-id="a">One</p><p data-block-id="b">Two</p>');
  const copied = state.doc.slice(0, 5);
  state = apply(state, state.tr.replace(state.doc.content.size, state.doc.content.size, copied));
  state = apply(state, state.tr.replace(0, 0, copied));
  const [first, ...rest] = ids(state);
  expect(rest.slice(0, 2)).toEqual(["a", "b"]);
  expect(first).toMatch(/^new/);
  expect(new Set(ids(state)).size).toBe(4);
  expect(blockIds.blockOf(state, "a")?.node.textContent).toBe("One");
});

test("a copy pasted mid-line gets new ids", () => {
  // a copy pasted mid-line, the rest of the line joining its last block, gets new ids, and the original keeps its own
  let state = load('<p data-block-id="a">Line</p><blockquote data-block-id="q"><p data-block-id="b">Quoted</p></blockquote>');
  // "Quote", copied from the quote with its line left open: the text after the cursor joins the copy.
  const copied = state.doc.slice(7, 13);
  state = apply(state, state.tr.replace(1, 1, copied));
  expect(blockIds.blockOf(state, "q")?.pos).toBeGreaterThan(state.doc.child(0).nodeSize);
  expect(blockIds.blockOf(state, "b")?.node.textContent).toBe("Quoted");
  expect(new Set(ids(state)).size).toBe(ids(state).length);
});

test("a duplicated list item and its paragraph get new ids", () => {
  let state = load('<ul data-block-id="l"><li data-block-id="i"><p data-block-id="p">Item</p></li></ul>');
  const item = state.doc.firstChild!.firstChild!;
  state = apply(state, state.tr.insert(1 + item.nodeSize, item));
  const all = ids(state);
  expect(all.slice(0, 3)).toEqual(["l", "i", "p"]);
  expect(all).toHaveLength(5);
  expect(new Set(all).size).toBe(5);
});

test("default ids are 12 hex characters without randomUUID", () => {
  // the default ids are 12 random hex characters, made without randomUUID (missing on plain-http pages)
  const randomUUID = crypto.randomUUID;
  Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
  try {
    let state = stateOf(union(basicSetup(), blockIds()), ({ doc, p }) => doc(p("One")));
    state = apply(state, state.tr.insertText("!", 1));
    const [id] = ids(state);
    expect(id).toMatch(/^[0-9a-f]{12}$/);
  } finally {
    Object.defineProperty(crypto, "randomUUID", { value: randomUUID, configurable: true });
  }
});
