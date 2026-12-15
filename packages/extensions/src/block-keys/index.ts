import { Priority, defineKeymap, deleteBackward, indent, outdent, union, withPriority } from "@editor-components/core";
import { type Command, TextSelection } from "prosemirror-state";

/** Tab never moves focus out of the page, so what you type next lands in it. Runs after every other Tab. */
const keepFocus: Command = () => true;

/**
 * Backspace at the start of a to-do or other textblock turns it into a paragraph first; the next
 * Backspace joins it to the block above. A heading joins at once, its text taking the type of the
 * block above; the first block's heading (on the page, or in a column) turns into text, or with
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
    // Only top-level blocks: on the page, or in a column, whose blocks are the page's split across
    // the row. A column is isolating and takes any block; a list item's paragraph has its own rules
    // (the list's lift), and a caption isn't a block.
    const parent = $from.node(-1);
    const index = $from.index(-1);
    if ($from.depth !== 1 && !(parent.type.spec.isolating && parent.canReplaceWith(index, index + 1, paragraph))) return false;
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
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, start, end)).setMeta("addToHistory", false));
  return true;
};

/**
 * Move the textblock at the selection into the block above it, as its last block: under a list's
 * last item, into a toggle, a toggle heading, a quote or a callout. False where the block above
 * holds no blocks (a paragraph, a heading), and in a list item, a table cell or code, whose Tab is their own.
 */
const nestInBlockAbove: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const block = $from.parent;
  if (!block.isTextblock || block.type.spec.code || !$from.sameParent($to) || $from.depth < 1) return false;
  const parent = $from.node(-1);
  const index = $from.index(-1);
  if (index === 0 || parent.type.name === "list_item" || parent.type.spec.tableRole) return false;
  let target = parent.child(index - 1);
  let end = $from.before() - 1; // the end of the block above's content
  // Into a list's last item: one level, so a list nested at the end of that item doesn't take it.
  while (target.lastChild?.type.name === "list_item") {
    target = target.lastChild;
    end -= 1;
  }
  if (target.isTextblock || target.isAtom || !target.canReplaceWith(target.childCount, target.childCount, block.type)) return false;
  if (dispatch) {
    const start = $from.before();
    const tr = state.tr.delete(start, $from.after()).insert(end, block);
    tr.setSelection(TextSelection.create(tr.doc, end + ($from.pos - start), end + ($to.pos - start)));
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/** Options for `defineBlockKeys`. */
export interface BlockKeysOptions {
  /** Backspace at the start of a heading that is the first block leaves it a heading, rather than turning it into text. */
  keepFirstHeading?: boolean;
  /** Tab moves a block into the block above it, under a list's last item or into a toggle or quote, as `indent`'s last handler. */
  tabNests?: boolean;
}

/** Keys for a page of blocks: Tab stays in the page, Backspace unformats before it joins, ⌘A grows. */
export function defineBlockKeys({ keepFirstHeading = false, tabNests = false }: BlockKeysOptions = {}) {
  return union(
    deleteBackward.handler(backspaceToParagraph(keepFirstHeading)),
    tabNests ? withPriority(indent.handler(nestInBlockAbove), Priority.low) : union(),
    defineKeymap({ "Mod-a": selectBlockThenAll }),
    withPriority(union(indent.handler(keepFocus), outdent.handler(keepFocus)), Priority.lowest),
  );
}
