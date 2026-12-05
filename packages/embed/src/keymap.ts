import type { ResolvedPos } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { closeEmbedPicker, toggleEmbedCaption } from "./commands";
import { isCaptioned } from "./plugin";

type Dir = "up" | "down" | "left" | "right" | "backward";

/** The cursor, when it is at the edge of its line in the direction it is going. */
function atEdge(state: EditorState, view: EditorView | undefined, dir: Dir) {
  const { $cursor } = state.selection as TextSelection;
  if (!$cursor) return null;
  const forward = dir === "down" || dir === "right";
  const edge = forward ? $cursor.parentOffset === $cursor.parent.content.size : $cursor.parentOffset === 0;
  if (view ? !view.endOfTextblock(dir, state) : !edge) return null;
  return $cursor;
}

/** The embed or bookmark beside the cursor's line, on the side it is going. */
function blockBeside($cursor: ResolvedPos, forward: boolean): number | null {
  if ($cursor.depth === 0) return null;
  const $line = $cursor.doc.resolve(forward ? $cursor.after() : $cursor.before());
  const node = forward ? $line.nodeAfter : $line.nodeBefore;
  if (!node || !isCaptioned(node)) return null;
  return forward ? $line.pos : $line.pos - node.nodeSize;
}

const select = (state: EditorState, pos: number) => state.tr.setSelection(NodeSelection.create(state.doc, pos)).scrollIntoView();

/**
 * Arrows reach an embed as a whole: from the line beside it they select it, and from it they go on
 * past it, or into its caption when it has one.
 */
const arrow =
  (dir: Dir): Command =>
  (state, dispatch, view) => {
    const forward = dir === "down" || dir === "right";
    const { selection } = state;
    if (selection instanceof NodeSelection && isCaptioned(selection.node)) {
      const { node, from, to } = selection;
      const next =
        forward && node.content.size
          ? TextSelection.create(state.doc, from + 1)
          : Selection.findFrom(state.doc.resolve(forward ? to : from), forward ? 1 : -1, true);
      dispatch?.((next ? state.tr.setSelection(next) : state.tr).scrollIntoView());
      return true;
    }
    const $cursor = atEdge(state, view, dir);
    if (!$cursor) return false;
    if (!forward && isCaptioned($cursor.parent)) {
      dispatch?.(select(state, $cursor.before()));
      return true;
    }
    const block = blockBeside($cursor, forward);
    if (block === null) return false;
    dispatch?.(select(state, block));
    return true;
  };

/** Enter in a caption starts a new line below the block, taking the words after the cursor. */
const enterInCaption: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const paragraph = state.schema.nodes.paragraph;
  if (!isCaptioned($from.parent) || !$from.sameParent($to) || !paragraph) return false;
  if (dispatch) {
    const rest = $from.parent.content.cut($to.parentOffset);
    const tr = state.tr.delete($from.pos, $from.end());
    const after = tr.mapping.map($from.after());
    tr.insert(after, paragraph.create(null, rest));
    dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
  }
  return true;
};

/** Enter on a selected embed or bookmark starts a line below it. */
const enterOnBlock: Command = (state, dispatch) => {
  const { selection } = state;
  const paragraph = state.schema.nodes.paragraph;
  if (!(selection instanceof NodeSelection) || !isCaptioned(selection.node) || !paragraph) return false;
  if (dispatch) {
    const tr = state.tr.insert(selection.to, paragraph.create());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.to + 1)).scrollIntoView());
  }
  return true;
};

/**
 * Backspace at the start of a caption selects its block; at the start of the line after one, it
 * selects it too, removing the line if it was empty.
 */
const backspace: Command = (state, dispatch, view) => {
  const $cursor = atEdge(state, view, "backward");
  if (!$cursor) return false;
  if (isCaptioned($cursor.parent)) {
    dispatch?.(select(state, $cursor.before()));
    return true;
  }
  const block = blockBeside($cursor, false);
  if (block === null) return false;
  if (dispatch) {
    const tr = state.tr;
    if (!$cursor.parent.content.size && $cursor.node(-1).childCount > 1) tr.delete($cursor.before(), $cursor.after());
    dispatch(tr.setSelection(NodeSelection.create(tr.doc, block)).scrollIntoView());
  }
  return true;
};

/** The keys around embeds and bookmarks: arrows, Enter, Backspace, Escape for the picker, ⌘⌥M for the caption. */
export const embedKeys: Record<string, Command> = {
  ArrowUp: arrow("up"),
  ArrowLeft: arrow("left"),
  ArrowDown: arrow("down"),
  ArrowRight: arrow("right"),
  Enter: (state, dispatch) => enterInCaption(state, dispatch) || enterOnBlock(state, dispatch),
  Backspace: backspace,
  Escape: closeEmbedPicker(),
  "Mod-Alt-m": toggleEmbedCaption(),
};
