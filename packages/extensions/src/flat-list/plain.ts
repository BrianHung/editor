import type { Command } from "@editor-components/core";
import { changedRanges } from "@editor-components/core/internal";
import { splitBlock } from "prosemirror-commands";
import { isListNode } from "prosemirror-flat-list";
import type { Node } from "prosemirror-model";
import type { Transaction } from "prosemirror-state";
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
 * `tr` with each plain item its edit left holding only its line lifted out of its list, as such an
 * item is only that line. The commands that can leave one (Shift+Tab taking a body's last block out,
 * a join of its body into the line) dispatch through this, so the tidying is part of their step. One
 * that another peer's merge leaves is valid content, drawn and written as its line alone.
 */
export function unwrapBare(tr: Transaction): Transaction {
  const bare = new Set<number>();
  for (const { from, to } of changedRanges([tr]))
    tr.doc.nodesBetween(Math.max(0, from - 1), Math.min(tr.doc.content.size, to + 1), (node, pos) => {
      if (isPlainItem(node) && node.childCount === 1) bare.add(pos);
      return !node.isTextblock;
    });
  // The deepest first, so an outer one's position holds while an inner one is lifted.
  for (const pos of [...bare].sort((a, b) => b - a)) {
    const node = tr.doc.nodeAt(pos);
    const range = node && tr.doc.resolve(pos + 1).blockRange(tr.doc.resolve(pos + node.nodeSize - 1));
    const target = range && liftTarget(range);
    if (range && target != null) tr.lift(range, target);
  }
  return tr;
}

/** `command`, its edit dispatched with the plain items it leaves bare unwrapped (`unwrapBare`). */
export const keepingPlainItems =
  (command: Command): Command =>
  (state, dispatch, view) =>
    command(state, dispatch && ((tr) => dispatch(unwrapBare(tr))), view);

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
