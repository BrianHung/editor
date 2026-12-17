import { type Command, Effect } from "@editor-components/core";
import { isDOMElement } from "@editor-components/core/internal";
import { undoInputRule } from "prosemirror-inputrules";
import { type EditorState, NodeSelection, Selection, TextSelection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { closeMath, closeMathTo, isMath, mathEditModeOf, openMathAt, openOf, setOpen } from "./editing";

/** Take out the equation at `pos`: an inline one goes, a block one becomes an empty line, the cursor there. */
function removeMath(state: EditorState, pos: number, dispatch?: (tr: Transaction) => void) {
  const node = state.doc.nodeAt(pos);
  if (!isMath(node)) return false;
  if (!dispatch) return true;
  const tr = Effect.add(state.tr, setOpen.of(null));
  const paragraph = state.schema.nodes.paragraph;
  const $pos = state.doc.resolve(pos);
  if (node.isBlock && paragraph && $pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, paragraph)) {
    tr.replaceWith(pos, pos + node.nodeSize, paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, pos + 1));
  } else {
    tr.delete(pos, pos + node.nodeSize);
    tr.setSelection(Selection.near(tr.doc.resolve(pos)));
  }
  dispatch(tr.scrollIntoView());
  return true;
}

/** Whether the line at `pos` runs right to left, so the arrow keys swap their sides. */
function rtl(view: EditorView | undefined, pos: number) {
  const win = view?.dom.ownerDocument.defaultView;
  if (!view || !win) return false;
  const { node } = view.domAtPos(pos);
  const element = isDOMElement(node) ? node : node.parentNode;
  return isDOMElement(element) && win.getComputedStyle(element).direction === "rtl";
}

/**
 * An arrow key, by the cursor: next to an inline equation it opens it from that side (the cursor at
 * its source's near end); at the edge of an equation's source it leaves on that side. In place, an
 * arrow off the end of a line onto a block equation opens it too; with a popover that selects it.
 */
export const mathArrow =
  (dir: "left" | "right" | "up" | "down"): Command =>
  (state, dispatch, view) => {
    if (view && !view.editable) return false;
    const { selection } = state;
    if (!(selection instanceof TextSelection) || !selection.empty) return false;
    const $cursor = selection.$from;
    const horizontal = dir === "left" || dir === "right";
    const forward = horizontal ? (dir === "right") !== rtl(view, $cursor.pos) : dir === "down";
    if (isMath($cursor.parent)) {
      const atEdge = horizontal
        ? $cursor.parentOffset === (forward ? $cursor.parent.content.size : 0)
        : $cursor.parent.isBlock && (!view || view.endOfTextblock(dir));
      return atEdge && closeMathTo(forward ? "after" : "before")(state, dispatch);
    }
    if (horizontal) {
      const node = forward ? $cursor.nodeAfter : $cursor.nodeBefore;
      if (node?.type.name === "math_inline")
        return openMathAt(forward ? $cursor.pos : $cursor.pos - node.nodeSize, { select: forward ? "start" : "end" })(state, dispatch);
    }
    if (mathEditModeOf(state) === "in-place" && $cursor.depth > 0 && view?.endOfTextblock(dir)) {
      const $edge = state.doc.resolve(forward ? $cursor.after() : $cursor.before());
      const node = forward ? $edge.nodeAfter : $edge.nodeBefore;
      if (node?.type.name === "math_block")
        return openMathAt(forward ? $edge.pos : $edge.pos - node.nodeSize, { select: forward ? "start" : "end" })(state, dispatch);
    }
    return false;
  };

/** Enter: on a selected equation, open it; in an equation's source, leave it. */
export const mathEnter: Command = (state, dispatch, view) => {
  const { selection } = state;
  if (selection instanceof NodeSelection && isMath(selection.node))
    return (!view || view.editable) && openMathAt(selection.from, { select: mathEditModeOf(state) === "in-place" ? "end" : "all" })(state, dispatch);
  return !!openOf(state) && closeMath(state, dispatch);
};

/** Shift-Enter in a block equation's source: a new line. In an inline one, leave it. */
export const mathNewline: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!$from.sameParent($to) || !isMath($from.parent)) return false;
  if ($from.parent.isInline) return closeMath(state, dispatch);
  dispatch?.(state.tr.insertText("\n").scrollIntoView());
  return true;
};

/** ⌘A in an equation's source selects the source first, as in a code block. */
export const mathSelectAll: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!$from.sameParent($to) || !isMath($from.parent)) return false;
  const from = $from.start();
  const to = $from.end();
  if ($from.pos === from && $to.pos === to) return false;
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
  return true;
};

/**
 * Backspace (`forward` for Delete) by an equation: right after (before) an inline one it selects it,
 * so a second press deletes it; in an empty source it takes the equation out, and at the start
 * (end) of a full one it does nothing rather than reach past it.
 */
export const mathDelete =
  (forward: boolean): Command =>
  (state, dispatch) => {
    const { selection } = state;
    if (selection instanceof NodeSelection && isMath(selection.node) && selection.node.content.size === 0) return removeMath(state, selection.from, dispatch);
    if (!(selection instanceof TextSelection) || !selection.empty) return false;
    const $cursor = selection.$from;
    if (isMath($cursor.parent)) {
      if ($cursor.parentOffset !== (forward ? $cursor.parent.content.size : 0)) return false;
      return $cursor.parent.content.size === 0 ? removeMath(state, $cursor.before(), dispatch) : true;
    }
    const node = forward ? $cursor.nodeAfter : $cursor.nodeBefore;
    if (node?.type.name !== "math_inline") return false;
    dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, forward ? $cursor.pos : $cursor.pos - node.nodeSize)));
    return true;
  };

/**
 * Backspace right after `$$` and a space made a block equation (which opens it, selected for a
 * popover): put the text back, as the history's Backspace does, with the cursor after it rather
 * than the restored line selected.
 */
export const undoMathRule: Command = (state, dispatch) => {
  const { selection } = state;
  if (!(selection instanceof NodeSelection) || !isMath(selection.node)) return false;
  return undoInputRule(state, dispatch && ((tr) => dispatch(tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(selection.to)), -1)))));
};
