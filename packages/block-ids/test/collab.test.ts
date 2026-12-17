// @vitest-environment jsdom
import { nodeAttr, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { collabPeers, type Peer } from "@editor-components/test-utils";
import type { EditorState } from "prosemirror-state";
import { expect, test } from "vitest";
import { blockIds, findBlock } from "../src";

// The same `id` attribute, without the plugin that fills it in: a peer that doesn't run block-ids.
const idAttrOnly = nodeAttr.of({ type: (t) => t.isBlock && !t.isLeaf && t !== t.schema.topNodeType, attr: "id", default: null, toDOM: "data-block-id" });

// People editing one document. Each peer's ids are its name and a count, so a test can tell who
// minted an id, and how many each minted.
function setup(content: string, names = ["a", "b"], without: string[] = []) {
  const minted: Record<string, string[]> = {};
  const extensions = Object.fromEntries(
    names.map((name) => {
      const mine: string[] = (minted[name] = []);
      const ids = blockIds({ generateId: () => mine[mine.push(`${name}${mine.length + 1}`) - 1]! });
      return [name, union(basicSetup(), without.includes(name) ? idAttrOnly : ids)];
    }),
  );
  const { peers, sync } = collabPeers(content, extensions);
  return { peers, sync, minted };
}

/** Each block's id and text, in document order. */
const blocks = (state: EditorState) => {
  const out: [unknown, string][] = [];
  state.doc.descendants((node) => {
    if (node.isTextblock) out.push([node.attrs.id, node.textContent]);
  });
  return out;
};

/** Both peers hold the same document, and no id appears twice. */
const converged = (...peers: Peer[]) => {
  for (const peer of peers) expect(peer.state.doc.toJSON()).toEqual(peers[0]!.state.doc.toJSON());
  const ids = blocks(peers[0]!.state).map(([id]) => id);
  expect(new Set(ids).size).toBe(ids.length);
};

const doc = '<p data-block-id="x">One</p><p data-block-id="y">Two</p><p data-block-id="z">Three</p>';

test("a peer's edits never change existing ids", () => {
  const {
    peers: [a, b],
    sync,
    minted,
  } = setup(doc);
  a!.edit((s) => s.tr.insertText("!", 4));
  a!.edit((s) => s.tr.setBlockType(7, 7, s.schema.nodes.heading!, { level: 2 }));
  a!.edit((s) => s.tr.split(14));
  sync();
  converged(a!, b!);
  expect(blocks(b!.state)).toEqual([
    ["x", "One!"],
    ["y", "Two"],
    ["z", "Th"],
    ["a1", "ree"],
  ]);
  expect(minted).toEqual({ a: ["a1"], b: [] });
});

test("concurrent splits give each new block one shared id", () => {
  // concurrent splits of one block: each new block gets one id, from the peer that made it, the same on both
  const {
    peers: [a, b],
    sync,
    minted,
  } = setup(doc);
  a!.edit((s) => s.tr.split(2)); // O|ne
  b!.edit((s) => s.tr.split(3)); // On|e
  sync();
  converged(a!, b!);
  expect(blocks(a!.state).slice(0, 3)).toEqual([
    ["x", "O"],
    ["a1", "n"],
    ["b1", "e"],
  ]);
  expect(minted).toEqual({ a: ["a1"], b: ["b1"] });
});

test("concurrent pastes give each copy one id from its paster", () => {
  // concurrent pastes of the same block: each copy gets one id from its paster, and the original keeps its own
  const {
    peers: [a, b],
    sync,
    minted,
  } = setup(doc);
  a!.edit((s) => s.tr.replace(s.doc.content.size, s.doc.content.size, s.doc.slice(0, 5)));
  b!.edit((s) => s.tr.replace(0, 0, s.doc.slice(0, 5)));
  sync();
  converged(a!, b!);
  expect(blocks(a!.state)).toEqual([
    ["b1", "One"],
    ["x", "One"],
    ["y", "Two"],
    ["z", "Three"],
    ["a1", "One"],
  ]);
  expect(minted).toEqual({ a: ["a1"], b: ["b1"] });
});

test("Return at a block's start keeps its id during peer typing", () => {
  // Return at a block's start keeps its id on its text while the other peer types in it
  const {
    peers: [a, b],
    sync,
    minted,
  } = setup(doc);
  a!.edit((s) => s.tr.split(1));
  b!.edit((s) => s.tr.insertText("!", 4));
  sync();
  converged(a!, b!);
  expect(findBlock(b!.state, "x")?.node.textContent).toBe("One!");
  expect(blocks(b!.state)[0]).toEqual(["a1", ""]);
  expect(minted).toEqual({ a: ["a1"], b: [] });
});

test("a block moved by both peers keeps its id on the first copy", () => {
  // a block both peers moved at once keeps its id on the first copy, and the next edit gives the second one id on both
  const {
    peers: [a, b],
    sync,
    minted,
  } = setup(doc);
  // Each drags "Three" somewhere else: delete it, insert it again.
  a!.edit((s) => s.tr.delete(10, 17).replace(5, 5, s.doc.slice(10, 17)));
  b!.edit((s) => s.tr.delete(10, 17).replace(0, 0, s.doc.slice(10, 17)));
  sync();
  // The merge holds two copies; neither peer renames a block on another's edit.
  expect(minted).toEqual({ a: [], b: [] });
  a!.edit((s) => s.tr.insertText("?", 2));
  sync();
  converged(a!, b!);
  expect(blocks(b!.state).map(([id]) => id)).toEqual(["z", "x", "a1", "y"]);
  expect(minted).toEqual({ a: ["a1"], b: [] });
});

test("a block from a peer without block-ids gets one id", () => {
  // a block from a peer without block-ids gets one id, from the next peer to edit, and the others take it
  const {
    peers: [a, b, c],
    sync,
    minted,
  } = setup(doc, ["a", "b", "c"], ["a"]);
  a!.edit((s) => s.tr.insert(0, s.schema.nodes.paragraph!.create(null, s.schema.text("Zero"))));
  sync();
  expect(blocks(b!.state)[0]).toEqual([null, "Zero"]);
  expect(minted).toEqual({ a: [], b: [], c: [] });
  b!.edit((s) => s.tr.insertText("!", 10));
  sync();
  converged(a!, b!, c!);
  expect(blocks(c!.state)[0]).toEqual(["b1", "Zero"]);
  expect(minted).toEqual({ a: [], b: ["b1"], c: [] });
});

test("peers repairing a repeated id at once keep the later", () => {
  // two peers repairing a repeated id at once each mint one, and both keep the later, as the README says
  const {
    peers: [a, b],
    sync,
    minted,
  } = setup(doc);
  a!.edit((s) => s.tr.delete(10, 17).replace(5, 5, s.doc.slice(10, 17)));
  b!.edit((s) => s.tr.delete(10, 17).replace(0, 0, s.doc.slice(10, 17)));
  sync();
  a!.edit((s) => s.tr.insertText("?", 2));
  b!.edit((s) => s.tr.insertText("!", 2));
  sync();
  converged(a!, b!);
  expect(minted).toEqual({ a: ["a1"], b: ["b1"] });
  expect(blocks(a!.state).map(([id]) => id)).toEqual(["z", "x", "b1", "y"]);
});
