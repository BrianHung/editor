import { createDedentListCommand, createIndentListCommand, createToggleListCommand, isListNode } from "prosemirror-flat-list";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import type { Command } from "@editor-components/core";
import { isFolded } from "../toggle-list/fold";
import { keepingPlainItems, unwrapBare } from "./plain";

/** `command` in an editor with `flatList`'s `list`, and false in one without, where prosemirror-flat-list's own throw. */
export const withFlatList =
  (command: Command): Command =>
  (state, dispatch, view) =>
    !!state.schema.nodes.list && command(state, dispatch, view);

/**
 * Where the selection ends, as Tab and Shift+Tab take it: past the blocks under an item whose line it
 * ends on, so the item moves with them as a nested list's does, and past a folded toggle's hidden
 * body wherever in it the selection ends.
 */
function selectedTo(state: EditorState): number | undefined {
  const { $to } = state.selection;
  for (let depth = $to.depth; depth > 0; depth--)
    if (isListNode($to.node(depth))) return $to.index(depth) === 0 || isFolded(state, $to.before(depth)) ? $to.end(depth) - 1 : undefined;
  return undefined;
}

/** Whether `item`'s block at `index` can take the blocks after it as its own, as a quote can. */
function holdsRest(item: Node, index: number): boolean {
  const block = item.child(index);
  return block.canReplace(block.childCount, block.childCount, item.content, index + 1, item.childCount);
}

/**
 * Shift+Tab on blocks in an item's body, with blocks after them the last can't hold (a paragraph
 * can't hold a paragraph): the item splits before the selection, so its first block becomes the
 * line of a plain item beside the one it left, and the blocks after it nest under it, as Notion's
 * outdented block takes them. The line stays what it was, with no marker: never a bullet or a toggle
 * it wasn't, for the blocks it took.
 */
function splitOut(state: EditorState): Transaction | null {
  const { $from, $to } = state.selection;
  let depth = $from.depth;
  while (depth > 0 && !isListNode($from.node(depth))) depth--;
  const item = $from.node(depth);
  const index = $from.index(depth);
  // Only within one item's body, its line not selected, its body in sight, and blocks after the selection.
  if (depth === 0 || index === 0 || $to.depth < depth || $to.before(depth) !== $from.before(depth)) return null;
  const last = $to.index(depth);
  if (last >= item.childCount - 1 || isFolded(state, $from.before(depth)) || holdsRest(item, last)) return null;
  return state.tr.split($from.posAtIndex(index, depth), 1, [{ type: item.type, attrs: { kind: "plain" } }]);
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
export const indentList: Command = withFlatList(keepingPlainItems((state, dispatch, view) => createIndentListCommand(strictTo(state))(state, dispatch, view)));
const dedent: Command = (state, dispatch, view) => createDedentListCommand(strictTo(state))(state, dispatch, view);
/**
 * Move the selected items one level out (Shift+Tab). An item at the top declines, leaving the key to
 * what is bound after it (`blockKeys` keeps focus in the editor): it leaves its list by Backspace,
 * or by Enter when empty. A plain item left with only its line is that line.
 */
export const outdentList: Command = withFlatList((state, dispatch, view) => {
  const { $from, $to } = state.selection;
  let depth = $from.depth;
  while (depth > 0 && !isListNode($from.node(depth))) depth--;
  // At the top of its lists, in the page or in a quote, callout or cell.
  if (depth > 0 && !isListNode($from.node(depth - 1)) && $from.index(depth) === 0) return false;
  const split = splitOut(state);
  if (split) {
    dispatch?.(unwrapBare(split).scrollIntoView());
    return true;
  }
  // prosemirror-flat-list's dedent moves the blocks after the selection's into a list of their own,
  // which a node of fixed parts (a code figure's caption) can't hold: there, nothing moves out.
  const range = $from.blockRange($to);
  const list = state.schema.nodes.list;
  if (!range || !list || (!isListNode(range.parent) && !range.parent.canReplaceWith(range.startIndex, range.endIndex, list))) return false;
  let tr: Transaction | undefined;
  if (!dedent(state, (made) => (tr = made), view)) return false;
  if (tr) dispatch?.(unwrapBare(tr));
  return true;
});

/** The kinds of list a command makes: prosemirror-flat-list's own, each with its marker. */
export type ListKind = "bullet" | "ordered" | "task" | "toggle";

/**
 * The kinds of item a flat list holds: a list's, and `"plain"`, a block with blocks under it and no
 * marker, which Shift+Tab leaves when a block leaves an item taking the blocks after it. No command
 * makes one, as no list is plain.
 */
export type ItemKind = ListKind | "plain";

/**
 * Make the selected blocks items of this kind, turn the items they are into this kind, or, when
 * they already are, take them out of their list (⌘⇧8, ⌘⇧7).
 */
export const toggleList = ({ kind }: { kind: ListKind }): Command => withFlatList(createToggleListCommand({ kind }));
