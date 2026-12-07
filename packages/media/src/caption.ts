import type { Node, ResolvedPos } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/*
 * Blocks that are selected whole and whose inline content is their caption: an image, an embed, a
 * bookmark. They share how the selection reaches them and leaves them.
 */

/** A captioned block the selection is on: selected whole, or with the cursor in its caption. */
export interface CaptionedBlock {
  pos: number;
  node: Node;
  /** The cursor is in its caption, rather than the block selected whole. */
  inCaption: boolean;
}

/** The captioned block (one that passes `test`) the selection is on, if it is on one. */
export function captionedBlockAt(state: EditorState, test: (node: Node) => boolean): CaptionedBlock | null {
  const { selection } = state;
  if (selection instanceof NodeSelection && test(selection.node)) return { pos: selection.from, node: selection.node, inCaption: false };
  const { $from, $to } = selection;
  if ($from.depth > 0 && test($from.parent) && $from.sameParent($to)) return { pos: $from.before(), node: $from.parent, inCaption: true };
  return null;
}

type Dir = "up" | "down" | "left" | "right" | "backward";

/** The cursor, when it is at the edge of its line in the direction it is going. */
function atEdge(state: EditorState, view: EditorView | undefined, dir: Dir) {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor) return null;
  const forward = dir === "down" || dir === "right";
  const edge = forward ? $cursor.parentOffset === $cursor.parent.content.size : $cursor.parentOffset === 0;
  if (view ? !view.endOfTextblock(dir, state) : !edge) return null;
  return $cursor;
}

const select = (state: EditorState, pos: number) => state.tr.setSelection(NodeSelection.create(state.doc, pos)).scrollIntoView();

/**
 * The keys around captioned blocks (those that pass `test`), for a keymap of their own:
 *
 * - Arrows reach a block as a whole: from the line beside it they select it, and from it they go on
 *   past it, or into its caption when it has one. Back out of a caption, they select it. Past the
 *   first or last block of the page they are left to the next handler, such as the gap cursor's.
 * - Enter in a caption starts a new line below the block, taking the words after the cursor; it never
 *   splits the block in two.
 * - Backspace at the start of a caption selects its block; at the start of the line after one, it
 *   selects it too, removing the line if it was empty.
 */
export function captionedBlockKeys(
  test: (node: Node) => boolean,
): Record<"ArrowUp" | "ArrowLeft" | "ArrowDown" | "ArrowRight" | "Enter" | "Backspace", Command> {
  /** The block beside the cursor's line, on the side it is going. */
  const beside = ($cursor: ResolvedPos, forward: boolean): number | null => {
    if ($cursor.depth === 0) return null;
    const $line = $cursor.doc.resolve(forward ? $cursor.after() : $cursor.before());
    const node = forward ? $line.nodeAfter : $line.nodeBefore;
    if (!node || !test(node)) return null;
    return forward ? $line.pos : $line.pos - node.nodeSize;
  };

  const arrow =
    (dir: Dir): Command =>
    (state, dispatch, view) => {
      const forward = dir === "down" || dir === "right";
      const { selection } = state;
      if (selection instanceof NodeSelection && test(selection.node)) {
        const { node, from, to } = selection;
        const next =
          forward && node.content.size
            ? TextSelection.create(state.doc, from + 1)
            : Selection.findFrom(state.doc.resolve(forward ? to : from), forward ? 1 : -1, true);
        // At the start or end of the page the key goes on: a gap cursor's handler puts one beside it.
        if (!next) return false;
        dispatch?.(state.tr.setSelection(next).scrollIntoView());
        return true;
      }
      const $cursor = atEdge(state, view, dir);
      if (!$cursor) return false;
      if (!forward && test($cursor.parent)) {
        dispatch?.(select(state, $cursor.before()));
        return true;
      }
      const block = beside($cursor, forward);
      if (block === null) return false;
      dispatch?.(select(state, block));
      return true;
    };

  const enter: Command = (state, dispatch) => {
    const { $from, $to } = state.selection;
    const paragraph = state.schema.nodes.paragraph;
    if (!test($from.parent) || !$from.sameParent($to) || !paragraph) return false;
    if (dispatch) {
      const rest = $from.parent.content.cut($to.parentOffset);
      const tr = state.tr.delete($from.pos, $from.end());
      const after = tr.mapping.map($from.after());
      tr.insert(after, paragraph.create(null, rest));
      dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
    }
    return true;
  };

  const backspace: Command = (state, dispatch, view) => {
    const $cursor = atEdge(state, view, "backward");
    if (!$cursor) return false;
    if (test($cursor.parent)) {
      dispatch?.(select(state, $cursor.before()));
      return true;
    }
    const block = beside($cursor, false);
    if (block === null) return false;
    if (dispatch) {
      const tr = state.tr;
      if (!$cursor.parent.content.size && $cursor.node(-1).childCount > 1) tr.delete($cursor.before(), $cursor.after());
      dispatch(tr.setSelection(NodeSelection.create(tr.doc, block)).scrollIntoView());
    }
    return true;
  };

  return { ArrowUp: arrow("up"), ArrowLeft: arrow("left"), ArrowDown: arrow("down"), ArrowRight: arrow("right"), Enter: enter, Backspace: backspace };
}
