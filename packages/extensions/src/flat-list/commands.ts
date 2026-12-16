import { createDedentListCommand, createIndentListCommand, isListNode } from "prosemirror-flat-list";
import type { Node } from "prosemirror-model";
import type { Command, EditorState, Transaction } from "prosemirror-state";
import { isFolded } from "../toggle-list/fold";

/** `command` in an editor with `defineFlatList`'s `list`, and false in one without, where prosemirror-flat-list's own throw. */
export const withFlatList =
  (command: Command): Command =>
  (state, dispatch, view) =>
    !!state.schema.nodes.list && command(state, dispatch, view);

/**
 * Where the selection ends, as Tab and Shift+Tab take it: past the blocks under an item whose line it
 * ends on, so the item moves with them as a nested list's does; past a folded toggle's hidden body
 * wherever in it the selection ends; and past the blocks after it in an item when the last selected
 * one can't hold them, so they move out beside it rather than in a new item of their own.
 */
function selectedTo(state: EditorState): number | undefined {
  const { $to } = state.selection;
  for (let depth = $to.depth; depth > 0; depth--) {
    const item = $to.node(depth);
    if (!isListNode(item)) continue;
    const index = $to.index(depth);
    return index === 0 || isFolded(state, $to.before(depth)) || !holdsRest(item, index) ? $to.end(depth) - 1 : undefined;
  }
  return undefined;
}

/** Whether `item`'s block at `index` can take the blocks after it as its own, as a quote can. */
function holdsRest(item: Node, index: number): boolean {
  // A selection ending after the item's last block (a node or all selected) leaves nothing after it.
  if (index >= item.childCount - 1) return true;
  const block = item.child(index);
  return block.canReplace(block.childCount, block.childCount, item.content, index + 1, item.childCount);
}

/** Strict nesting, over the items `selectedTo` reaches. */
function strictTo(state: EditorState): { strict: true; to?: number } {
  const to = selectedTo(state);
  return to === undefined ? { strict: true } : { strict: true, to };
}

/**
 * Nest the selected items one level deeper, under the item before them (Tab). Strict, as a page of
 * blocks has it: an item is never more than one level under the line above.
 */
export const indentList: Command = withFlatList((state, dispatch, view) => createIndentListCommand(strictTo(state))(state, dispatch, view));
const dedent: Command = (state, dispatch, view) => createDedentListCommand(strictTo(state))(state, dispatch, view);
/**
 * Move the selected items one level out (Shift+Tab). An item at the top stays where it is: it leaves
 * its list by Backspace, or by Enter when empty.
 */
export const outdentList: Command = withFlatList((state, dispatch, view) => {
  const { $from } = state.selection;
  let depth = $from.depth;
  while (depth > 0 && !isListNode($from.node(depth))) depth--;
  // At the top of its lists, in the page or in a quote, callout or cell.
  if (depth > 0 && !isListNode($from.node(depth - 1)) && $from.index(depth) === 0) return true;
  // prosemirror-flat-list's dedent throws on some items holding a code figure ("Content does not
  // fit in gap"), though asked it says yes: it is run to answer, and an edit it can't make is none.
  let tr: Transaction | undefined;
  try {
    if (!dedent(state, (made) => (tr = made), view)) return false;
  } catch {
    return false;
  }
  if (tr) dispatch?.(tr);
  return true;
});
