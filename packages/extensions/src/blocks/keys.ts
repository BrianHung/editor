import { type Command, deleteBackward, indent, keymap, outdent, Prec, type Extension, skipHistory, sameFor } from "@editor-components/core";

import { Fragment, type Node, NodeRange } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { canJoin } from "prosemirror-transform";
import { hasTitle } from "../utils/structure";
import { plainItem } from "../list/shared";

/** Tab never moves focus out of the page, so what you type next lands in it. Runs after every other Tab. */
const keepFocus: Command = () => true;

/**
 * Backspace at the start of a to-do or other textblock turns it into a paragraph first; the next
 * Backspace joins it to the block above. A heading joins at once, its text taking the type of the
 * block above; the first block's heading (on the page, or in a column, quote or callout) turns into text, or with
 * `keepFirstHeading` stays. A heading first in a column after the first is the columns' Backspace,
 * which joins it into the column before.
 */
const backspaceToParagraph =
  (keepFirstHeading: boolean): Command =>
  (state, dispatch) => {
    const { $from, empty } = state.selection;
    const paragraph = state.schema.nodes.paragraph;
    if (!paragraph || !empty || $from.parentOffset !== 0 || !$from.parent.isTextblock) return false;
    const block = $from.parent;
    if (block.type === paragraph || block.type.spec.code) return false;
    // Blocks on the page, or in anything that holds blocks as the page does (a column, a quote, a
    // callout). A list item or a toggle opens with its own title, whose rules are the list's (its
    // lift), and a caption isn't a block.
    const parent = $from.node(-1);
    const index = $from.index(-1);
    if ($from.depth !== 1 && (hasTitle(parent) || !parent.canReplaceWith(index, index + 1, paragraph))) return false;
    const first = index === 0;
    if (block.type.name === "heading" && (!first || keepFirstHeading)) return first;
    dispatch?.(state.tr.setBlockType($from.before(), $from.after(), paragraph));
    return true;
  };

/** ⌘A selects the block's text first, then everything. */
const selectBlockThenAll: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!$from.parent.isTextblock || !$from.sameParent($to)) return false;
  const start = $from.start();
  const end = $from.end();
  if ($from.pos === start && $to.pos === end) return false;
  dispatch?.(skipHistory(state.tr.setSelection(TextSelection.create(state.doc, start, end))));
  return true;
};

/**
 * Move the textblock at the selection into the block above it, as its last block: under a list's
 * last item, into a toggle, a toggle heading, a quote or a callout, and, with flat lists, under a
 * paragraph, the two made a plain item. The first item of a list goes as an item of a list of its
 * kind, joining one that ends the block above. False where the block above holds no blocks (a
 * heading, or a paragraph without flat lists), and in a later item or line of a list, a table cell
 * or code, whose Tab is their own.
 */
export const nestInBlockAbove: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const block = $from.parent;
  if (!block.isTextblock || block.type.spec.code || !$from.sameParent($to) || $from.depth < 1) return false;
  // What moves, from where: the textblock, or a list's first item in a list of its own kind.
  let depth = $from.depth;
  let moved: Node = block;
  let from = $from.before();
  let to = $from.after();
  if ($from.node(-1).type.name === "list_item") {
    if ($from.depth < 3 || $from.index(-1) !== 0 || $from.index(-2) !== 0) return false;
    const list = $from.node(-2);
    depth -= 2;
    moved = list.copy(Fragment.from($from.node(-1)));
    from = list.childCount === 1 ? $from.before(-2) : $from.before(-1);
    to = list.childCount === 1 ? $from.after(-2) : $from.after(-1);
  }
  const parent = $from.node(depth - 1);
  const index = $from.index(depth - 1);
  if (index === 0 || parent.type.spec.tableRole) return false;
  let target = parent.child(index - 1);
  // Under a paragraph, with flat lists, the two become a plain item: the paragraph's line, the block under it.
  // A paragraph is the default block where the moved one stands, which in a page with a title isn't
  // the document's first one. An item's own line is no such paragraph: the block is under it already.
  const text = parent.contentMatchAt(index).defaultType;
  const heads = index === 1 && hasTitle(parent);
  const item = moved === block && target.type === text && !heads ? plainItem(state.schema, Fragment.from([target, block])) : null;
  if (item) {
    // Wrapped where they are, a structure step, so suggest mode and collaboration see the two kept.
    if (dispatch) {
      const range = new NodeRange(state.doc.resolve(from - target.nodeSize), state.doc.resolve(to), depth - 1);
      dispatch(state.tr.wrap(range, [{ type: item.type, attrs: item.attrs }]).scrollIntoView());
    }
    return true;
  }
  let end = $from.before(depth) - 1; // the end of the block above's content
  // Into a list's last item: one level, so a list nested at the end of that item doesn't take it.
  while (target.lastChild?.type.name === "list_item") {
    target = target.lastChild;
    end -= 1;
  }
  if (target.isTextblock || target.isAtom || !target.canReplaceWith(target.childCount, target.childCount, moved.type)) return false;
  if (dispatch) {
    const offset = end + (moved === block ? 0 : 2) - $from.before();
    const tr = state.tr.delete(from, to).insert(end, moved);
    let anchor = $from.pos + offset;
    let head = $to.pos + offset;
    if (moved !== block && target.lastChild?.type === moved.type && canJoin(tr.doc, end)) {
      const joined = tr.steps.length;
      tr.join(end);
      anchor = tr.mapping.slice(joined).map(anchor);
      head = tr.mapping.slice(joined).map(head);
    }
    tr.setSelection(TextSelection.create(tr.doc, anchor, head));
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/** Options for `blockKeys`. */
export interface BlockKeysOptions {
  /** Backspace at the start of a heading that is the first block leaves it a heading, rather than turning it into text. */
  keepFirstHeading?: boolean | undefined;
  /** Tab moves a block into the block above it, under a list's last item, into a toggle or quote, or, with flat lists, under a paragraph, as `indent`'s last handler. */
  tabNests?: boolean | undefined;
}

// Made once for each set of options, so the feature added twice adds the same parts.
const blockKeysParts = sameFor(
  (keepFirstHeading: Exclude<BlockKeysOptions["keepFirstHeading"], undefined>, tabNests: Exclude<BlockKeysOptions["tabNests"], undefined>): Extension => [
    deleteBackward.handler.of(backspaceToParagraph(keepFirstHeading)),
    tabNests ? Prec.low(indent.handler.of(nestInBlockAbove)) : [],
    keymap.of({ "Mod-a": selectBlockThenAll }),
    Prec.lowest([indent.handler.of(keepFocus), outdent.handler.of(keepFocus)]),
  ],
);

/** Keys for a page of blocks: Tab stays in the page, Backspace unformats before it joins, ⌘A grows. */
export function blockKeys({ keepFirstHeading = false, tabNests = false }: BlockKeysOptions = {}): Extension {
  return blockKeysParts(keepFirstHeading, tabNests);
}
