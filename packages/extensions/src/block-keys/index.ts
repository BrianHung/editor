import { Priority, defineKeymap, deleteBackward, indent, outdent, union, withPriority } from "@editor-components/core";
import { type Command, TextSelection } from "prosemirror-state";

/** Tab never moves focus out of the page, so what you type next lands in it. Runs after every other Tab. */
const keepFocus: Command = () => true;

/**
 * Backspace at the start of a to-do or other textblock turns it into a paragraph first; the next
 * Backspace joins it to the block above. A heading joins at once, its text taking the type of the
 * block above, unless it is the first block.
 */
const backspaceToParagraph: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const paragraph = state.schema.nodes.paragraph;
  if (!paragraph || !empty || $from.parentOffset !== 0 || !$from.parent.isTextblock) return false;
  const block = $from.parent;
  if (block.type === paragraph || block.type.spec.code) return false;
  if (block.type.name === "heading" && $from.index(0) > 0) return false;
  // Only top-level blocks: a list item's paragraph has its own rules (the list's lift).
  if ($from.depth !== 1) return false;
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
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, start, end)));
  return true;
};

/** Keys for a page of blocks: Tab stays in the page, Backspace unformats before it joins, ⌘A grows. */
export function defineBlockKeys() {
  return union(
    deleteBackward.handler(backspaceToParagraph),
    defineKeymap({ "Mod-a": selectBlockThenAll }),
    withPriority(union(indent.handler(keepFocus), outdent.handler(keepFocus)), Priority.lowest),
  );
}
