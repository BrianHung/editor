import { Command, Effect, mode, modeOf, Prec, union, type Extension } from "@editor-components/core";
import { insertParagraph, skipHistory } from "@editor-components/core/internal";

import { type Attrs, Fragment, type Node, type ResolvedPos, type Slice } from "prosemirror-model";
import { type EditorState, NodeSelection, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { StepMap } from "prosemirror-transform";
import { holdsItems } from "../utils/list";
import { hasTitle } from "../utils/schema";

/** A run of sibling blocks: what a block's handle, its menu and the move keys act on. */
export interface BlockRange {
  /** Where the first block starts and the last one ends. */
  from: number;
  to: number;
  /** The node that holds them, and their indexes in it. */
  parent: Node;
  startIndex: number;
  endIndex: number;
}

const rangeAt = ($from: ResolvedPos, $to: ResolvedPos, depth: number): BlockRange => ({
  from: $from.before(depth + 1),
  to: $to.after(depth + 1),
  parent: $from.node(depth),
  startIndex: $from.index(depth),
  endIndex: $to.indexAfter(depth),
});

/**
 * A node at the document's top outside the `block` group, such as a page's title, is no block: it
 * has no handle, and blocks don't move past it. Nor is a table's row or cell: they move as lines.
 * The table itself is a block.
 */
const isFixed = (node: Node, parent: Node): boolean => {
  const role = node.type.spec.tableRole;
  return (role != null && role !== "table") || (parent.type === parent.type.schema.topNodeType && !node.type.spec.group?.split(" ").includes("block"));
};

function blockRangeOf(state: EditorState, selection: Selection = state.selection): BlockRange | null {
  const { $from, $to } = selection;
  if (selection instanceof NodeSelection && selection.node.isBlock) {
    const $start = $from.doc.resolve(selection.from);
    if (isFixed(selection.node, $start.parent)) return null;
    return { from: selection.from, to: selection.to, parent: $start.parent, startIndex: $start.index(), endIndex: $start.index() + 1 };
  }
  if (!(selection instanceof TextSelection) && $from.pos < $to.pos && $from.sameParent($to) && !$from.parent.inlineContent) {
    const range = { from: $from.pos, to: $to.pos, parent: $from.parent, startIndex: $from.index(), endIndex: $to.index() };
    for (let i = range.startIndex; i < range.endIndex; i++) if (isFixed(range.parent.child(i), range.parent)) return null;
    return range;
  }
  // The range of blocks around the selection, never of inline nodes: in an inline node with content
  // (an equation being edited), `blockRange` alone would give the nodes of its line.
  const nodeRange = $from.blockRange($to, (node) => !node.inlineContent);
  if (!nodeRange) return null;
  let depth = nodeRange.depth;
  // Up from a paragraph to the item or container it stands for.
  while (depth > 0) {
    const parent = $from.node(depth);
    // A table cell's paragraphs move within it; cells don't move.
    if (parent.type.spec.isolating) break;
    const start = $from.index(depth);
    const end = $to.indexAfter(depth);
    const whole = start === 0 && end === parent.childCount;
    const title = start === 0 && hasTitle(parent);
    if (!whole && !title) break;
    depth--;
  }
  const range = rangeAt($from, $to, depth);
  for (let i = range.startIndex; i < range.endIndex; i++) if (isFixed(range.parent.child(i), range.parent)) return null;
  return range;
}

function blockRangeAt(state: EditorState, pos: number): BlockRange | null {
  const node = state.doc.nodeAt(pos);
  if (!node?.isBlock) return null;
  if (node.isTextblock) return blockRangeOf(state, TextSelection.create(state.doc, pos + 1));
  return blockRangeOf(state, NodeSelection.create(state.doc, pos));
}

/** Put the selection back where it was, shifted by `offset`, on the moved or copied blocks: any kind, through its own `map`. */
const shiftSelection = (tr: Transaction, selection: Selection, offset: number) => tr.setSelection(selection.map(tr.doc, StepMap.offset(offset)));

/**
 * Move the selected blocks past the block above (`-1`) or below (`1`), keeping the selection on
 * them. Doesn't apply at the start or end of their container, but in a flat list's item, where they
 * move out to the item's own level, above or below it.
 */
const moveBlock =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const range = blockRangeOf(state);
    if (!range) return false;
    const index = dir < 0 ? range.startIndex - 1 : range.endIndex;
    // Out past the edge of a flat list's item, to its own level: above or below the item.
    const edge = index >= range.parent.childCount || index < 0 || (index === 0 && hasTitle(range.parent));
    if (edge) return range.parent.type.isInGroup("flatList") && moveOut(state, range, dir, dispatch);
    const neighbour = range.parent.child(index);
    if (isFixed(neighbour, range.parent)) return false;
    // The blocks and their neighbour swap places, if the container takes them in that order:
    // a list item's paragraph stays its first block.
    const moved = state.doc.slice(range.from, range.to).content;
    const [lo, hi] = dir < 0 ? [index, range.endIndex] : [range.startIndex, index + 1];
    const swapped = dir < 0 ? moved.append(Fragment.from(neighbour)) : Fragment.from(neighbour).append(moved);
    if (!range.parent.canReplace(lo, hi, swapped)) return false;
    if (dispatch) {
      // The neighbour moves rather than the blocks, which keep what maps through them: a fold, a comment.
      const size = neighbour.nodeSize;
      const tr =
        dir < 0
          ? state.tr.insert(range.to, neighbour).delete(range.from - size, range.from)
          : state.tr.delete(range.to, range.to + size).insert(range.from, neighbour);
      dispatch(shiftSelection(tr, state.selection, dir * size).scrollIntoView());
    }
    return true;
  };

/** Move the blocks of a range out of the item that holds them, to just before or after it. */
function moveOut(state: EditorState, range: BlockRange, dir: -1 | 1, dispatch?: (tr: Transaction) => void) {
  const $item = state.doc.resolve(range.from);
  if ($item.depth < 1) return false;
  const blocks = state.doc.slice(range.from, range.to).content;
  // The item must hold what stays, and its parent the blocks, beside it.
  const index = $item.index(-1) + (dir < 0 ? 0 : 1);
  if (!range.parent.canReplace(range.startIndex, range.endIndex) || !$item.node(-1).canReplace(index, index, blocks)) return false;
  const target = dir < 0 ? $item.before() : $item.after() - blocks.size;
  if (dispatch) {
    const tr = state.tr.delete(range.from, range.to).insert(target, blocks);
    dispatch(shiftSelection(tr, state.selection, target - range.from).scrollIntoView());
  }
  return true;
}

/** Copy the selected blocks below themselves and select the copy. */
const duplicate: Command = (state, dispatch) => {
  const range = blockRangeOf(state);
  if (!range) return false;
  const slice = state.doc.slice(range.from, range.to);
  if (!range.parent.canReplace(range.endIndex, range.endIndex, slice.content)) return false;
  if (dispatch) {
    const tr = state.tr.insert(range.to, slice.content);
    dispatch(shiftSelection(tr, state.selection, range.to - range.from).scrollIntoView());
  }
  return true;
};

/**
 * What deleting the blocks from `from` to `to` in `doc` deletes: them, with the node holding them
 * when they are all it holds and it may go. A column whose last block goes goes too, rather than
 * refilled with an empty paragraph, so the row it leaves is repaired as when its last block moves
 * out. Not a table's cell or row, which line up with the others.
 */
function deletionRange(doc: Node, from: number, to: number): { from: number; to: number } {
  for (let $from = doc.resolve(from); $from.depth > 0; $from = doc.resolve(from)) {
    const holder = $from.parent;
    const index = $from.index(-1);
    if (from !== $from.start() || to !== $from.end() || !holder.type.spec.isolating || holder.type.spec.tableRole) break;
    if (!$from.node(-1).canReplace(index, index + 1)) break;
    [from, to] = [$from.before(), $from.after()];
  }
  return { from, to };
}

const deleteBlock: Command = (state, dispatch) => {
  const range = blockRangeOf(state);
  if (!range) return false;
  if (dispatch) {
    const { from, to } = deletionRange(state.doc, range.from, range.to);
    const tr = state.tr.delete(from, to);
    const pos = Math.min(from, tr.doc.content.size);
    dispatch(tr.setSelection(Selection.near(tr.doc.resolve(pos))).scrollIntoView());
  }
  return true;
};

/** Blocks `blockActions.moveOut` took out of the document: where to, as the host named it, and the blocks. */
export interface MovedBlocks {
  to: string;
  content: Slice;
}

const blocksMovedOut = Effect.define<MovedBlocks>({ name: "blocksMovedOut" });

const moveBlocksOut =
  (to: string): Command =>
  (state, dispatch, view) => {
    const range = blockRangeOf(state);
    if (!range || modeOf(state) !== "edit") return false;
    const content = state.doc.slice(range.from, range.to);
    const moving = (tr: Transaction) => Effect.add(mode.directEdit(skipHistory(tr)), blocksMovedOut.of({ to, content }));
    return deleteBlock(state, dispatch && ((tr) => dispatch(moving(tr))), view);
  };

/** A flat list's attributes that carry to the next item, as its Enter carries them: its kind, not whether it is ticked. */
const splittableAttrs = (node: Node): Attrs =>
  Object.fromEntries(
    Object.entries(node.attrs).filter(([name]) => {
      const spec = node.type.spec.attrs?.[name];
      return !!spec && "splittable" in spec && !!spec.splittable;
    }),
  );

/**
 * The empty block that goes at `$at` beside `node`: another item of the list there, another to-do or
 * flat list item of `node`'s kind, unticked, or null for a paragraph.
 */
function nextOfKind(node: Node, $at: ResolvedPos): Node | null {
  if (holdsItems($at.parent)) return $at.parent.type.contentMatch.defaultType?.createAndFill() ?? null;
  if (node.type.name === "checklist_item" || node.type.isInGroup("flatList")) return node.type.createAndFill(splittableAttrs(node));
  return null;
}

/**
 * Add an empty block beside the block at `pos`, below it or with `above` above it, and put the
 * cursor in it, as a block handle's add button does. Beside a list item it is another item of the same
 * list, and beside a to-do or a flat list's item another of its kind, unticked; beside anything else
 * a paragraph. A list takes the new item inside it, at its end or start, as a list of one item
 * stands for the item.
 */
const addBlock =
  (pos: number, { above = false }: { above?: boolean | undefined } = {}): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    if (!node?.isBlock) return false;
    const at = holdsItems(node) ? (above ? pos + 1 : pos + node.nodeSize - 1) : above ? pos : pos + node.nodeSize;
    const $at = state.doc.resolve(at);
    const block = nextOfKind(node, $at);
    if (!block) return insertParagraph(at)(state, dispatch);
    if (!$at.parent.canReplaceWith($at.index(), $at.index(), block.type)) return false;
    if (dispatch) {
      const tr = state.tr.insert(at, block);
      dispatch(tr.setSelection(Selection.near(tr.doc.resolve(at + 1))).scrollIntoView());
    }
    return true;
  };

/** Select the block at `pos` as a node, as a click on its handle does before a drag or a menu. */
const selectBlockAt =
  (pos: number): Command =>
  (state, dispatch) => {
    const range = blockRangeAt(state, pos);
    if (!range || range.endIndex - range.startIndex !== 1) return false;
    const node = state.doc.nodeAt(range.from);
    if (!node || !NodeSelection.isSelectable(node)) return false;
    dispatch?.(skipHistory(state.tr.setSelection(NodeSelection.create(state.doc, range.from))));
    return true;
  };

const moveBlockUp = Command.define({
  name: "moveBlockUp",
  keys: ["Mod-Shift-ArrowUp", "Alt-Shift-ArrowUp"],
  prec: Prec.default,
  fallback: moveBlock(-1),
});

const moveBlockDown = Command.define({
  name: "moveBlockDown",
  keys: ["Mod-Shift-ArrowDown", "Alt-Shift-ArrowDown"],
  prec: Prec.default,
  fallback: moveBlock(1),
});

const duplicateBlock = Command.define({ name: "duplicateBlock", keys: ["Mod-d"], prec: Prec.default, fallback: duplicate });

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Keys for whole blocks, so everything a block's handle does by dragging can be done from the
 * keyboard: `blockActions.moveUp` (⌘⇧↑) and `blockActions.moveDown` (⌘⇧↓) move the blocks the selection is in,
 * `blockActions.duplicate` (⌘D) duplicates them. Rebind one with its `bind`: `blockActions.duplicate.keys(["Mod-Shift-d"])`.
 */
export function blockActions(): Extension {
  return (made ??= union(moveBlockUp.keymap, moveBlockDown.keymap, duplicateBlock.keymap));
}

/** Add an empty block beside the block at `pos`, below it or with `above` above it, as a handle's add button does. */
blockActions.add = addBlock;

/** Select the block at `pos` as a node, as a click on its handle does. */
blockActions.selectAt = selectBlockAt;

/** What deleting the blocks from `from` to `to` deletes: them, with the node holding them when they are all it holds. */
blockActions.deletionRange = deletionRange;

/** Whether a node is no block a handle moves: a page's title, or a table's row or cell. */
blockActions.isFixed = isFixed;

/** Delete the selected blocks, putting the cursor in the block that takes their place. */
blockActions.remove = deleteBlock;

/** Copy the selected blocks below themselves and select the copy (⌘D). A named command, as `blockActions.moveUp` is. */
blockActions.duplicate = duplicateBlock;

/**
 * Move the selected blocks above the block before them, keeping the selection on them (⌘⇧↑, ⌥⇧↑).
 * Doesn't apply at the start of their container, but in a flat list's item, where they move out
 * to the item's own level, above it. A named command: move its keys with `blockActions.moveUp.keys(keys)`.
 */
blockActions.moveUp = moveBlockUp;

/** Move the selected blocks below the block after them, as `blockActions.moveUp` moves them up (⌘⇧↓, ⌥⇧↓). */
blockActions.moveDown = moveBlockDown;

/**
 * Delete the selected blocks and hand them to the host's place `to` (another page, a channel),
 * heard as `blockActions.movedOut` once the transaction is applied. Only in the `"edit"` mode: a move
 * can't be a suggestion, as rejecting its deletion would leave the blocks in both places, so it is
 * a `directEdit`, which `suggestions.propose` lets through too. Kept out of the undo history for the same
 * reason: undo would copy the blocks back while the host keeps them.
 */
blockActions.moveOut = moveBlocksOut;

/**
 * Carried by the transaction that moved blocks out (`blockActions.moveOut`), so the host takes them only
 * once they have left: `onEffect(blockActions.movedOut, ({ to, content }) => pages.append(to, content))`.
 */
blockActions.movedOut = blocksMovedOut;

/** The block that starts at `pos`, as `blockActions.rangeOf` reads it: a list item's first paragraph stands for the item. */
blockActions.rangeAt = blockRangeAt;

/**
 * The blocks a selection is in, as a person sees them: a list item rather than its first paragraph,
 * a toggle heading rather than its heading, and a quote rather than its only paragraph. A selected
 * block node is itself, and so are whole blocks selected as such (a block selection's, its ends
 * between them): an item's first paragraph selected alone is the paragraph.
 */
blockActions.rangeOf = blockRangeOf;
