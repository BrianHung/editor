import type { ResolvedPos } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { toggleImageCaption } from "./commands";

type Dir = "up" | "down" | "left" | "right" | "backward";

/** The cursor is at the start (or end) of its line, in the direction it is going. */
function atEdge(state: EditorState, view: EditorView | undefined, dir: Dir) {
  const { $cursor } = state.selection as TextSelection;
  if (!$cursor) return null;
  const forward = dir === "down" || dir === "right";
  const edge = forward ? $cursor.parentOffset === $cursor.parent.content.size : $cursor.parentOffset === 0;
  if (view ? !view.endOfTextblock(dir === "backward" ? "backward" : dir, state) : !edge) return null;
  return $cursor;
}

/** The image block beside the cursor's line, on the side it is going. */
function imageBeside($cursor: ResolvedPos, forward: boolean): number | null {
  if ($cursor.depth === 0) return null;
  const $line = $cursor.doc.resolve(forward ? $cursor.after() : $cursor.before());
  const node = forward ? $line.nodeAfter : $line.nodeBefore;
  if (node?.type.name !== "image_block") return null;
  return forward ? $line.pos : $line.pos - node.nodeSize;
}

const select = (state: EditorState, pos: number) => state.tr.setSelection(NodeSelection.create(state.doc, pos)).scrollIntoView();

/**
 * Arrows reach an image block as a whole: from the line beside it they select it, and from it they
 * go on to the line past it, or into its caption when it has one.
 */
const arrow =
  (dir: Dir): Command =>
  (state, dispatch, view) => {
    const forward = dir === "down" || dir === "right";
    const { selection } = state;
    if (selection instanceof NodeSelection && selection.node.type.name === "image_block") {
      const { node, from, to } = selection;
      let next: Selection | null;
      if (forward && node.content.size) next = TextSelection.create(state.doc, from + 1);
      else next = forward ? Selection.findFrom(state.doc.resolve(to), 1, true) : Selection.findFrom(state.doc.resolve(from), -1, true);
      // At the end of the page, it stays selected.
      if (dispatch) dispatch((next ? state.tr.setSelection(next) : state.tr).scrollIntoView());
      return true;
    }
    const $cursor = atEdge(state, view, dir);
    if (!$cursor) return false;
    // Back out of a caption, to its image.
    if (!forward && $cursor.parent.type.name === "image_block") {
      dispatch?.(select(state, $cursor.before()));
      return true;
    }
    const image = imageBeside($cursor, forward);
    if (image === null) return false;
    dispatch?.(select(state, image));
    return true;
  };

/**
 * Enter in a caption starts a new line below the image, taking the words after the cursor; it
 * never splits the image in two.
 */
const enterInCaption: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const paragraph = state.schema.nodes.paragraph;
  if ($from.parent.type.name !== "image_block" || !$from.sameParent($to) || !paragraph) return false;
  if (dispatch) {
    const end = $from.end();
    const rest = $from.parent.content.cut($to.parentOffset);
    const tr = state.tr.delete($from.pos, end);
    const after = tr.mapping.map($from.after());
    tr.insert(after, paragraph.create(null, rest));
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/**
 * Backspace at the start of a caption selects its image; at the start of the line after an image,
 * it selects the image too, removing the line if it was empty.
 */
const backspace: Command = (state, dispatch, view) => {
  const $cursor = atEdge(state, view, "backward");
  if (!$cursor) return false;
  if ($cursor.parent.type.name === "image_block") {
    dispatch?.(select(state, $cursor.before()));
    return true;
  }
  const image = imageBeside($cursor, false);
  if (image === null) return false;
  if (dispatch) {
    const tr = state.tr;
    if (!$cursor.parent.content.size && $cursor.node(-1).childCount > 1) tr.delete($cursor.before(), $cursor.after());
    dispatch(tr.setSelection(NodeSelection.create(tr.doc, image)).scrollIntoView());
  }
  return true;
};

/** The keys around image blocks: arrows, Enter and Backspace in captions, ⌘⌥M for the caption. */
export const imageKeys: Record<string, Command> = {
  ArrowUp: arrow("up"),
  ArrowLeft: arrow("left"),
  ArrowDown: arrow("down"),
  ArrowRight: arrow("right"),
  Enter: enterInCaption,
  Backspace: backspace,
  "Mod-Alt-m": toggleImageCaption(),
};
