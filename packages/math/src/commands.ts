import { Command, Prec } from "@editor-components/core";
import { isInCode } from "@editor-components/core/internal";
import { NodeSelection } from "prosemirror-state";
import { enterMathIn, mathEditModeOf } from "./editing";

/**
 * Inline math from the selection (⌘⌥E): the selected text in a line becomes the equation's source.
 * With nothing selected, an empty equation goes in at the cursor, open for editing.
 */
export const mathInlineFromSelection: Command = (state, dispatch) => {
  const type = state.schema.nodes.math_inline;
  const { $from, $to, from, to, empty } = state.selection;
  if (!type || !$from.sameParent($to) || !$from.parent.inlineContent || isInCode($from)) return false;
  if (!$from.parent.canReplaceWith($from.index(), $to.indexAfter(), type)) return false;
  if (!dispatch) return true;
  const latex = empty ? "" : state.doc.textBetween(from, to, " ");
  const tr = state.tr.replaceWith(from, to, type.create(null, latex ? state.schema.text(latex) : null));
  dispatch((latex ? tr : enterMathIn(tr, from, "start", mathEditModeOf(state))).scrollIntoView());
  return true;
};

/**
 * A block equation, open for editing: in place of an empty paragraph, or after the block the
 * selection ends in. A selected inline equation turns into a block one, keeping its source.
 */
export const insertMathBlock: Command = (state, dispatch) => {
  const type = state.schema.nodes.math_block;
  if (!type) return false;
  const { selection } = state;
  const inline = selection instanceof NodeSelection && selection.node.type.name === "math_inline" ? selection.node : null;
  const $to = selection.$to;
  // The innermost line the selection ends in, so a list item or a table cell keeps the equation;
  // none when a block is selected whole.
  let depth = $to.depth;
  while (depth > 0 && !$to.node(depth).isTextblock) depth--;
  const block = depth > 0 ? $to.node(depth) : null;
  // A line holding only the selected equation is empty once it goes.
  const emptyLine = !!block && (block.content.size === 0 || (!!inline && block.childCount === 1));
  const from = !block ? $to.pos : emptyLine ? $to.before(depth) : $to.after(depth);
  const $at = state.doc.resolve(from);
  if (!$at.parent.canReplaceWith($at.index(), $at.index() + (emptyLine ? 1 : 0), type)) return false;
  if (!dispatch) return true;
  const tr = state.tr;
  if (inline) tr.delete(selection.from, selection.to);
  const at = tr.mapping.map(from);
  tr.replaceWith(at, emptyLine && block ? tr.mapping.map(from + block.nodeSize) : at, type.create(null, inline?.content));
  dispatch(enterMathIn(tr, at, inline ? "end" : "start", mathEditModeOf(state)).scrollIntoView());
  return true;
};

/**
 * The selected text in a line as an inline equation's source, or a new empty one open for editing: ⌘⌥E.
 * A toolbar button runs it too, with the same handlers. Move it with `insertMathInline.keys(keys)`,
 * or take it off with `insertMathInline.keys([])`.
 */
export const insertMathInline = Command.define({ name: "insertMathInline", keys: ["Mod-Alt-e"], prec: Prec.high, fallback: mathInlineFromSelection });
