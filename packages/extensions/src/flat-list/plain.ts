import { isRemoteTransaction } from "@editor-components/core";
import { changedRanges } from "@editor-components/core/internal";
import { splitBlock } from "prosemirror-commands";
import { isListNode } from "prosemirror-flat-list";
import type { Node } from "prosemirror-model";
import { type Command, Plugin, type Transaction } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { flatListAttrsOf } from "./attrs";

/*
 * A plain item is a block with blocks under it, and no marker: its line is drawn where the blocks
 * beside it are, and its body indented under it, as a page's text block holds its children. Shift+Tab
 * makes one, when a block leaves an item taking the blocks after it.
 */

/** Whether `node` is a flat list's plain item. */
export const isPlainItem = (node: Node | null | undefined): node is Node => !!node && isListNode(node) && flatListAttrsOf(node).kind === "plain";

/**
 * A plain item with no blocks under it is only its line, so an edit that leaves one (its last block
 * outdented or deleted) takes it away too. Each peer does this for its own edits, which reach the
 * others already done: tidied on receipt too, every peer would lift the line out, and the lifts
 * merge into a copy of it each. One that a merge leaves is drawn and written as its line alone, and
 * the next edit in it takes it away.
 */
export const unwrapBarePlainItems = new Plugin({
  appendTransaction(transactions, _old, state) {
    if (!transactions.some((tr) => tr.docChanged) || transactions.some((tr) => isRemoteTransaction(tr, state))) return null;
    const bare: number[] = [];
    for (const { from, to } of changedRanges(transactions))
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (isPlainItem(node) && node.childCount === 1 && !bare.includes(pos)) bare.push(pos);
        return !node.isTextblock;
      });
    if (!bare.length) return null;
    let tr: Transaction | null = null;
    // The deepest last, so an outer one's positions hold while an inner one is unwrapped.
    for (const pos of bare.sort((a, b) => b - a)) {
      tr ??= state.tr;
      const node = tr.doc.nodeAt(pos);
      const range = node && tr.doc.resolve(pos + 1).blockRange(tr.doc.resolve(pos + node.nodeSize - 1));
      const target = range && liftTarget(range);
      if (range && target != null) tr.lift(range, target);
    }
    return tr?.docChanged ? tr : null;
  },
});

/**
 * Enter in a plain item's line, over blocks under it, splits the line as a paragraph's: what is
 * after the caret starts the first block under it, as Notion's text block with children does,
 * rather than a new item taking the blocks away.
 */
export const splitPlainLine: Command = (state, dispatch, view) => {
  const { $from } = state.selection;
  const item = $from.depth > 1 ? $from.node(-1) : null;
  if (!isPlainItem(item) || item.childCount < 2 || $from.index(-1) !== 0 || !$from.parent.isTextblock || $from.parentOffset === 0) return false;
  return splitBlock(state, dispatch, view);
};
