import { defineNodeAttr, definePlugin, type Extension, union } from "@editor-components/core";
import type { Node, NodeType, ResolvedPos, Schema } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";

/** Which blocks get ids, and how ids are made. */
export interface BlockIdsOptions {
  /**
   * The node types that get an id: names, or a test of each type. Defaults to every textblock and
   * every other block that holds blocks, except `doc`.
   */
  types?: readonly string[] | ((type: NodeType) => boolean);
  /** Makes a new id. Defaults to 12 random hex characters. */
  generate?: () => string;
}

/** The attribute a block's id is kept in. */
export const BLOCK_ID = "id";

const isDefaultBlock = (type: NodeType) => type.isBlock && !type.isLeaf && type !== type.schema.topNodeType;

/** 12 random hex characters. `getRandomValues`, unlike `randomUUID`, works on plain-http pages too. */
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** The types that carry ids, by schema, so the helpers can tell a block id from another `id` attribute. */
const idTypes = new WeakMap<Schema, Set<NodeType>>();

/** The block-ids plugin's key. */
export const blockIdsKey = new PluginKey<boolean>("blockIds");

/**
 * Ids on blocks, kept in each node's `id` attribute and written to the DOM as `data-block-id`. A
 * block that has none gets one, and a block whose id repeats one before it gets a new one, so
 * splitting, pasting, duplicating and undoing leave every id unique. Ids already in a document are
 * kept.
 */
export function defineBlockIds({ types, generate = randomId }: BlockIdsOptions = {}): Extension {
  const names = Array.isArray(types) ? new Set<string>(types) : null;
  const test = typeof types === "function" ? types : names ? (type: NodeType) => names.has(type.name) : isDefaultBlock;
  return union(
    defineNodeAttr({
      type: test,
      attr: BLOCK_ID,
      default: null,
      toDOM: "data-block-id",
    }),
    definePlugin(({ schema }) => {
      const carriers = new Set(Object.values(schema.nodes).filter(test));
      idTypes.set(schema, carriers);
      return blockIdsPlugin(carriers, generate);
    }),
  );
}

function blockIdsPlugin(carriers: Set<NodeType>, generate: () => string): Plugin<boolean> {
  return new Plugin<boolean>({
    key: blockIdsKey,
    // Whether the document may hold a block without an id or a repeated one outside the latest edit.
    state: {
      init: (_, state) => !complete(state.doc, carriers),
      apply: (tr, stale) => (tr.getMeta(blockIdsKey) ? false : stale),
    },
    appendTransaction(trs, before, state) {
      if (!trs.some((tr) => tr.docChanged)) return null;
      const changed = changedRanges(trs);
      const stale = blockIdsKey.getState(state);
      if (!stale && !changed.some(({ from, to }) => startsBlockIn(state.doc, from, to, carriers))) return null;
      const tr = assignIds(state, carriers, changed, generate, (pos) => idBefore(trs, before.doc, pos, carriers));
      return tr.docChanged || stale ? tr.setMeta(blockIdsKey, true) : null;
    },
  });
}

/** Ranges of the final document that the transactions wrote. */
function changedRanges(trs: readonly Transaction[]): { from: number; to: number }[] {
  let ranges: { from: number; to: number }[] = [];
  for (const tr of trs)
    for (const map of tr.mapping.maps) {
      ranges = ranges.map(({ from, to }) => ({ from: map.map(from, -1), to: map.map(to, 1) }));
      map.forEach((_a, _b, from, to) => {
        ranges.push({ from, to });
      });
    }
  return ranges;
}

function startsBlockIn(doc: Node, from: number, to: number, carriers: Set<NodeType>): boolean {
  let found = false;
  doc.nodesBetween(from, Math.min(doc.content.size, to), (node, pos) => {
    if (found) return false;
    if (pos >= from && carriers.has(node.type)) found = true;
    return !node.isTextblock;
  });
  return found;
}

function complete(doc: Node, carriers: Set<NodeType>): boolean {
  const seen = new Set<string>();
  let ok = true;
  doc.descendants((node) => {
    if (!ok) return false;
    if (carriers.has(node.type)) {
      const id = node.attrs[BLOCK_ID];
      if (typeof id !== "string" || seen.has(id)) ok = false;
      else seen.add(id);
    }
    return !node.isTextblock;
  });
  return ok;
}

/**
 * Give an id to each block without one, and a new id to each block whose id another block also
 * has. Of blocks sharing an id, one the edit didn't write keeps it; otherwise the first does.
 */
function assignIds(
  state: EditorState,
  carriers: Set<NodeType>,
  changed: readonly { from: number; to: number }[],
  generate: () => string,
  previous: (pos: number) => string | null,
): Transaction {
  const blocks: { pos: number; id: unknown; written: boolean }[] = [];
  state.doc.descendants((node, pos) => {
    if (carriers.has(node.type)) blocks.push({ pos, id: node.attrs[BLOCK_ID], written: changed.some(({ from, to }) => pos >= from && pos < to) });
    return !node.isTextblock;
  });
  const keeper = new Map<string, number>();
  blocks.forEach(({ id, written }, i) => {
    if (typeof id !== "string") return;
    const kept = keeper.get(id);
    if (kept === undefined || (blocks[kept]!.written && !written)) keeper.set(id, i);
  });
  const used = new Set(keeper.keys());
  const tr = state.tr;
  blocks.forEach(({ pos, id }, i) => {
    if (typeof id === "string" && keeper.get(id) === i) return;
    // A block that lost its id (made a heading with `setBlockType`) takes back the one it had, if free.
    const back = id == null ? previous(pos) : null;
    let fresh = back && !used.has(back) ? back : generate();
    while (used.has(fresh)) fresh = generate();
    used.add(fresh);
    tr.setNodeAttribute(pos, BLOCK_ID, fresh);
  });
  return tr;
}

/** The id of the block that was at this position before the transactions. */
function idBefore(trs: readonly Transaction[], doc: Node, pos: number, carriers: Set<NodeType>): string | null {
  let at = pos;
  for (let i = trs.length - 1; i >= 0; i--) at = trs[i]!.mapping.invert().map(at, 1);
  const node = doc.nodeAt(at);
  const id = node?.attrs[BLOCK_ID];
  return node && carriers.has(node.type) && typeof id === "string" ? id : null;
}

/** The block with this id, and the position before it. */
export function findBlock(doc: Node, id: string): { node: Node; pos: number } | null {
  const carriers = idTypes.get(doc.type.schema);
  let found: { node: Node; pos: number } | null = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (node.attrs[BLOCK_ID] === id && carriers?.has(node.type)) found = { node, pos };
    return !node.isTextblock;
  });
  return found;
}

/** The id of the innermost block around a position: `blockIdAt(state.selection.$from)` or `blockIdAt(state, pos)`. */
export function blockIdAt($pos: ResolvedPos): string | null;
export function blockIdAt(state: EditorState, pos: number): string | null;
export function blockIdAt(at: ResolvedPos | EditorState, pos?: number): string | null {
  const $pos = pos === undefined ? (at as ResolvedPos) : (at as EditorState).doc.resolve(pos);
  const carriers = idTypes.get($pos.doc.type.schema);
  for (let depth = $pos.depth; depth > 0; depth--) {
    const node = $pos.node(depth);
    const id = node.attrs[BLOCK_ID];
    if (carriers?.has(node.type) && typeof id === "string") return id;
  }
  return null;
}
