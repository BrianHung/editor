import { addEffects } from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, TextSelection, type Transaction } from "prosemirror-state";
import { joinTextblockTo } from "../utils/join";
import { flipFold, isFolded, isToggleNode, summaryAt } from "./fold";

/**
 * Enter at the end of a summary: on an open toggle it starts the first block inside, on a folded
 * one the next block after it (another toggle in a list, folded as this one is, as Notion's; a
 * paragraph after a toggle heading). An empty summary is left to the list's own Enter, which leaves the list.
 *
 * Enter over text selected in a summary, here and below, is Enter at the caret the text's deletion
 * leaves: each takes the text out first.
 */
export const enterAtSummaryEnd: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const summary = summaryAt(state);
  const paragraph = state.schema.nodes.paragraph;
  if (!summary || !paragraph || !$from.sameParent($to) || $to.parentOffset !== $to.parent.content.size || $from.parentOffset === 0) return false;
  const { pos, node } = summary;
  const folded = isFolded(state, pos);
  // A paragraph inside an open toggle, or after a folded toggle heading.
  const $line = !folded || node.type.name === "toggle_heading" ? state.doc.resolve(folded ? pos + node.nodeSize : $to.after()) : null;
  if ($line && !$line.parent.canReplaceWith($line.index(), $line.index(), paragraph)) return false;
  if (dispatch) {
    const tr = state.tr.delete($from.pos, $to.pos);
    if ($line) {
      const at = tr.mapping.map($line.pos);
      tr.insert(at, paragraph.create()).setSelection(TextSelection.create(tr.doc, at + 1));
    } else {
      const at = tr.mapping.map(pos + node.nodeSize);
      // The next toggle: another item, or another toggle of a flat list.
      tr.insert(at, node.type.create(node.type.name === "list" ? { kind: "toggle" } : null, paragraph.create()));
      addEffects(tr, flipFold.of(at)).setSelection(TextSelection.create(tr.doc, at + 2));
    }
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/**
 * Enter inside a folded summary, with text on both sides of the caret the selection's deletion
 * leaves: what is after it starts the next block after the toggle, as Enter at its end does, and
 * the body stays folded under what is before it. The list's own split would take the body along
 * into the second half, open.
 */
export const splitFoldedSummary: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const summary = summaryAt(state);
  const paragraph = state.schema.nodes.paragraph;
  if (!summary || !paragraph || !$from.sameParent($to) || !isFolded(state, summary.pos)) return false;
  if ($from.parentOffset === 0 || $to.parentOffset === $to.parent.content.size) return false;
  if (dispatch) {
    const { pos, node } = summary;
    const line = paragraph.create(null, $to.parent.content.cut($to.parentOffset));
    const heading = node.type.name === "toggle_heading";
    const tr = state.tr.delete($from.pos, $from.end());
    const at = tr.mapping.map(pos + node.nodeSize);
    tr.insert(at, heading ? line : node.type.create(node.type.name === "list" ? { kind: "toggle" } : null, line));
    dispatch(tr.setSelection(TextSelection.create(tr.doc, at + (heading ? 1 : 2))).scrollIntoView());
  }
  return true;
};

/**
 * Enter at the start of a summary with text, or of a folded toggle's empty summary over a body: an
 * empty line goes above the toggle, and the cursor, the summary and its fold stay together. A split
 * would leave the toggle an empty summary, with the text first in its body (a toggle heading's), or
 * move the fold off it onto the new line (a toggle list's item). A flat list's toggle is left to the
 * list's own split, which does this.
 */
export const enterAtSummaryStart: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const summary = summaryAt(state);
  if (!summary || !$from.sameParent($to) || $from.parentOffset > 0 || summary.node.type.name === "list") return false;
  const { pos, node } = summary;
  const foldedOverBody = node.childCount > 1 && isFolded(state, pos);
  if ($to.parentOffset === $to.parent.content.size && !foldedOverBody) return false;
  const line = node.type.name === "toggle_heading" ? state.schema.nodes.paragraph?.createAndFill() : node.type.createAndFill();
  const $pos = state.doc.resolve(pos);
  if (!line || !$pos.parent.canReplaceWith($pos.index(), $pos.index(), line.type)) return false;
  dispatch?.(state.tr.delete($from.pos, $to.pos).insert(pos, line).scrollIntoView());
  return true;
};

/**
 * Backspace in a toggle's only line, an empty one, takes the line away and goes back to the end of
 * the summary, as in Notion, rather than moving the line out of the toggle.
 */
export const deleteEmptyBody: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.depth < 2 || $from.parent.content.size || $from.index(-1) !== 1) return false;
  const toggle = $from.node(-1);
  if (toggle.childCount !== 2 || !toggle.firstChild?.isTextblock || !isToggleNode(toggle, $from.node(-2))) return false;
  if (dispatch) {
    const tr = state.tr.delete($from.before(), $from.after());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.before() - 1)).scrollIntoView());
  }
  return true;
};

/**
 * Backspace and Delete at a toggle's edge join the two lines that meet there, and nothing else: the
 * toggle never takes in the blocks after it, nor gives up its summary. (ProseMirror's join would
 * wrap the next block into the toggle and then join the toggle with the one after, making that
 * one's summary a line of this one's body.) A folded toggle reads as its summary, so the line that
 * meets the block before or after it is the summary, never a line folded away.
 *
 * The end of the last line before `pos` someone sees, when the content before `pos` ends in a
 * toggle: an open one's last line, a folded one's summary. Null when it ends in no toggle; `-1` when
 * it does, but what ends it is no line (a divider), which a join can't reach.
 */
function lineBefore(state: EditorState, pos: number): number | null {
  const { doc } = state;
  let node = doc.resolve(pos).nodeBefore;
  let at = pos - (node?.nodeSize ?? 0);
  let toggle = false;
  while (node && !node.isTextblock) {
    if (isToggleNode(node, doc.resolve(at).parent)) {
      toggle = true;
      if (isFolded(state, at)) return node.firstChild?.isTextblock ? at + node.firstChild.nodeSize : -1;
    }
    const last: Node | null = node.lastChild;
    at += node.nodeSize - 1 - (last?.nodeSize ?? 0);
    node = last;
  }
  if (!toggle) return null;
  return node ? at + node.nodeSize - 1 : -1;
}

/** Move the textblock at `from` to the end of the line ending at `end`, which is before it, and put the cursor at the join. */
function joinLines(state: EditorState, end: number, from: number, dispatch?: (tr: Transaction) => void) {
  if (dispatch) {
    const tr = joinTextblockTo(state.tr, end, from);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).scrollIntoView());
  }
  return true;
}

/** Select the block at `pos`, as ProseMirror selects a block Delete can't join. */
function selectBlock(state: EditorState, pos: number, dispatch?: (tr: Transaction) => void) {
  dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, pos)).scrollIntoView());
  return true;
}

/** Where the block after `pos` starts, climbing out of the parents `pos` ends; and whether one of those was a toggle. */
function blockAfter(doc: Node, pos: number) {
  let $after = doc.resolve(pos);
  let toggle = false;
  while ($after.depth && $after.index() === $after.parent.childCount) {
    toggle ||= isToggleNode($after.parent, $after.node($after.depth - 1));
    $after = doc.resolve($after.after());
  }
  return { $after, toggle };
}

/** The first toggle down the first children of the block at `pos`, which a Delete before it reaches, or null. */
function toggleStarting(doc: Node, pos: number): number | null {
  for (let at = pos, node = doc.nodeAt(pos); node && !node.isTextblock; at++, node = node.firstChild) if (isToggleNode(node, doc.resolve(at).parent)) return at;
  return null;
}

/** Backspace at the start of a block right after a toggle: the block's line joins the toggle's last line in sight. */
export const joinBackwardAcrossToggle: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parentOffset > 0 || !$from.parent.isTextblock || $from.index(-1) === 0) return false;
  const end = lineBefore(state, $from.before());
  if (end === null) return false;
  if (end < 0) return selectBlock(state, $from.before() - (state.doc.resolve($from.before()).nodeBefore?.nodeSize ?? 0), dispatch);
  return joinLines(state, end, $from.before(), dispatch);
};

/**
 * Delete at the end of a line: from a folded summary or a toggle's last line, the next block's line
 * joins this one when it is a line; before a toggle, or a block a line can't take, Delete selects it.
 */
export const joinForwardAcrossToggle: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parentOffset < $from.parent.content.size) return false;
  const summary = summaryAt(state);
  const folded = !!summary && isFolded(state, summary.pos);
  const { $after, toggle } = blockAfter(state.doc, folded && summary ? summary.pos + summary.node.nodeSize : $from.after());
  const next = $after.nodeAfter;
  if (!next) return folded;
  const ahead = toggleStarting(state.doc, $after.pos);
  if (ahead !== null) return selectBlock(state, ahead, dispatch);
  if (!folded && !toggle) return false;
  return next.isTextblock ? joinLines(state, $from.pos, $after.pos, dispatch) : selectBlock(state, $after.pos, dispatch);
};
