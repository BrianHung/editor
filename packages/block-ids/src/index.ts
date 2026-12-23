import { StateEffect, type Extension, mode, nodeAttr, plugin, union, changedMapping, changedRanges, randomId } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";

import type { Node, NodeType } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";

/** Which blocks get ids, and how ids are made. */
export interface BlockIdsOptions {
  /**
   * The node types that get an id: names, or a test of each type. Defaults to every textblock and
   * every other block that holds blocks, except `doc`.
   */
  types?: readonly string[] | ((type: NodeType) => boolean) | undefined;
  /** Makes a new id. Defaults to 12 random hex characters. */
  generateId?: (() => string) | undefined;
}

/** The attribute a block's id is kept in. */
const BLOCK_ID = "id";

const blockIdOf = (node: Node): string | null => {
  const id: unknown = node.attrs[BLOCK_ID];
  return typeof id === "string" ? id : null;
};

const isDefaultBlock = (type: NodeType) => type.isBlock && !type.isLeaf && type !== type.schema.topNodeType;

interface IdsState {
  /** Whether the document may hold a block without an id or a repeated one outside the latest edit. */
  stale: boolean;
  /** The types that carry ids, so the helpers can tell a block id from another `id` attribute. */
  carriers: ReadonlySet<NodeType>;
}

/** The block-ids plugin's key. */
const blockIdsKey = new PluginKey<IdsState>("blockIds");

/**
 * Ids on blocks, kept in each node's `id` attribute and written to the DOM as `data-block-id`. A
 * block that has none gets one, and a block whose id repeats one before it gets a new one, so
 * splitting, pasting, duplicating and undoing leave every id unique. Ids already in a document are
 * kept.
 */
export function blockIds({ types, generateId = randomId }: BlockIdsOptions = {}): Extension {
  const names = Array.isArray(types) ? new Set<string>(types) : null;
  const test = typeof types === "function" ? types : names ? (type: NodeType) => names.has(type.name) : isDefaultBlock;
  return union(
    nodeAttr.of({
      type: test,
      attr: BLOCK_ID,
      default: null,
      toDOM: "data-block-id",
    }),
    plugin.compute([], ({ schema }) => blockIdsPlugin(new Set(Object.values(schema.nodes).filter(test)), generateId)),
  );
}

/** On the transaction that gave every block its id: the document is complete. */
const assigned = StateEffect.define<null>({ name: "assigned" });

function blockIdsPlugin(carriers: ReadonlySet<NodeType>, generateId: () => string): Plugin<IdsState> {
  const clean: IdsState = { stale: false, carriers };
  const dirty: IdsState = { stale: true, carriers };
  return new Plugin<IdsState>({
    key: blockIdsKey,
    state: {
      init: (_, state) => (complete(state.doc, carriers) ? clean : dirty),
      apply(tr, value, _before, state) {
        if (StateEffect.valuesOf(tr, assigned).length > 0) return clean;
        // Another peer's edit carries the ids its writer gave. It can still leave a repeat (two peers
        // moved the same block at once) or a block without one (a peer without block-ids), which the
        // next edit made here repairs.
        if (tr.docChanged && isRemoteTransaction(tr, state) && changedRanges([tr]).some(({ from, to }) => startsBlockIn(state.doc, from, to, carriers)))
          return complete(state.doc, carriers) ? clean : dirty;
        return value;
      },
    },
    appendTransaction(trs, before, state) {
      // Only the peer that writes a block gives it an id: another peer's edit arrives with its ids.
      const local = (tr: Transaction) => tr.docChanged && !isRemoteTransaction(tr, state);
      if (!trs.some(local)) return null;
      const changed = changedRanges(trs, local);
      const stale = blockIdsKey.getState(state)?.stale;
      if (!stale && !changed.some(({ from, to }) => startsBlockIn(state.doc, from, to, carriers))) return null;
      const tr = assignIds(state, carriers, changed, generateId, (pos) => idBefore(trs, before.doc, pos, carriers));
      // In the mode's guard as the edit it follows, which the guard let through (a suggested block gets its id).
      return tr.docChanged || stale ? StateEffect.add(mode.allowDocChange(tr), assigned.of(null)) : null;
    },
  });
}

function startsBlockIn(doc: Node, from: number, to: number, carriers: ReadonlySet<NodeType>): boolean {
  let found = false;
  doc.nodesBetween(from, Math.min(doc.content.size, to), (node, pos) => {
    if (found) return false;
    if (pos >= from && carriers.has(node.type)) found = true;
    return !node.isTextblock;
  });
  return found;
}

function complete(doc: Node, carriers: ReadonlySet<NodeType>): boolean {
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
 * has. Of blocks sharing an id, one the edit didn't write whole keeps it, then one with content over
 * an empty line, then one the edit didn't start, then the first.
 */
function assignIds(
  state: EditorState,
  carriers: ReadonlySet<NodeType>,
  changed: readonly { from: number; to: number }[],
  generateId: () => string,
  previous: (pos: number) => string | null,
): Transaction {
  const blocks: { pos: number; id: unknown; written: boolean; empty: boolean; started: boolean }[] = [];
  state.doc.descendants((node, pos) => {
    if (carriers.has(node.type)) {
      const written = changed.some(({ from, to }) => pos >= from && pos + node.nodeSize <= to);
      const started = changed.some(({ from, to }) => pos >= from && pos < to);
      blocks.push({ pos, id: node.attrs[BLOCK_ID], written, empty: node.isTextblock && node.content.size === 0, started });
    }
    return !node.isTextblock;
  });
  // Which of two blocks sharing an id keeps it: one the edit didn't write whole (a pasted copy never
  // takes the id from the block copied), then one with content over an empty line (Return at a block's
  // start gives the id to the half with the text, not the empty line above it), then one the edit
  // didn't start (a pasted copy the text after the cursor joined, so the edit wrote only its start),
  // then the first.
  const rank = (b: (typeof blocks)[number]) => (b.written ? 0 : 4) + (b.empty ? 0 : 2) + (b.started ? 0 : 1);
  const keeper = new Map<string, (typeof blocks)[number]>();
  for (const block of blocks) {
    if (typeof block.id !== "string") continue;
    const kept = keeper.get(block.id);
    if (!kept || rank(kept) < rank(block)) keeper.set(block.id, block);
  }
  const used = new Set(keeper.keys());
  const tr = state.tr;
  blocks.forEach((block) => {
    const { pos, id } = block;
    if (typeof id === "string" && keeper.get(id) === block) return;
    // A block that lost its id (made a heading with `setBlockType`) takes back the one it had, if free.
    const back = id == null ? previous(pos) : null;
    let fresh = back && !used.has(back) ? back : generateId();
    while (used.has(fresh)) fresh = generateId();
    used.add(fresh);
    tr.setNodeAttribute(pos, BLOCK_ID, fresh);
  });
  return tr;
}

/** The id of the block that was at this position before the transactions. */
function idBefore(trs: readonly Transaction[], doc: Node, pos: number, carriers: ReadonlySet<NodeType>): string | null {
  const at = trs.reduceRight((at, tr) => changedMapping(tr).invert().map(at, 1), pos);
  const node = doc.nodeAt(at);
  const id = node?.attrs[BLOCK_ID];
  return node && carriers.has(node.type) && typeof id === "string" ? id : null;
}

function findBlock(state: EditorState, id: string): { node: Node; pos: number } | null {
  const carriers = blockIdsKey.getState(state)?.carriers;
  let found: { node: Node; pos: number } | null = null;
  if (carriers)
    state.doc.descendants((node, pos) => {
      if (found) return false;
      if (node.attrs[BLOCK_ID] === id && carriers.has(node.type)) found = { node, pos };
      return !node.isTextblock;
    });
  return found;
}

function blockIdAt(state: EditorState, pos: number = state.selection.head): string | null {
  const carriers = blockIdsKey.getState(state)?.carriers;
  const $pos = state.doc.resolve(pos);
  for (let depth = $pos.depth; carriers && depth > 0; depth--) {
    const node = $pos.node(depth);
    const id = node.attrs[BLOCK_ID];
    if (carriers.has(node.type) && typeof id === "string") return id;
  }
  return null;
}

/** The id of the innermost block around `pos`, the selection's head by default. Null without the extension. */
blockIds.at = blockIdAt;

/** A block's id, or null for one without (not given one yet, or of a type that takes none). */
blockIds.idOf = blockIdOf;

/** The block with this id, and the position before it. Null without the extension. */
blockIds.blockOf = findBlock;
