import { addEffects, defineCommand, isInCode, Priority, StateEffect } from "@editor-components/core";
import { mapPos, skipHistory } from "@editor-components/core/internal";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, PluginKey, Selection } from "prosemirror-state";
import type { DecorationSet } from "prosemirror-view";
import { blockOfFirstLine } from "../utils/first-line";
import { flatListAttrsOf } from "../flat-list/attrs";

/**
 * What toggle lists, flat lists' toggles and toggle headings share: a toggle is a block whose first child is its
 * summary and whose other children fold away. Which toggles are folded is this reader's own, kept
 * in the editor's state and never in the document, so folding one never edits the page for others.
 */
export interface Folds {
  folded: ReadonlySet<number>;
  /** The arrow in each summary, `data-folded` on folded toggles, and the line in an empty open one. */
  decorations: DecorationSet;
}
export const key = new PluginKey<Folds>("toggle-list");
/** Fold or unfold the toggle at a position. */
export const flipFold = StateEffect.define<number>({ map: mapPos });

/**
 * Whether `node`, a child of `parent`, is a toggle: an item of a toggle list, a flat list's toggle
 * item, or a toggle heading. Its summary is its first child, a line or a block that holds none (a
 * divider). A flat list's toggle can be given other blocks first (a paste, a join, a step of a
 * command); those are no summary, so until it has a line first it is an item that folds nothing,
 * and an edit at the end of its first blocks can never reach a line folded away.
 */
export const isToggleNode = (node: Node, parent: Node | null) =>
  (node.type.name === "toggle_heading" ||
    (node.type.name === "list_item" && parent?.type.name === "toggle_list") ||
    (node.type.name === "list" && flatListAttrsOf(node).kind === "toggle")) &&
  isSummary(node.firstChild);

const isSummary = (node: Node | null) => !!node && (node.isTextblock || node.isLeaf);

/** Whether the node at `pos` is a toggle. */
export const isToggleAt = (doc: Node, pos: number) => {
  const node = doc.nodeAt(pos);
  return !!node && isToggleNode(node, doc.resolve(pos).parent);
};

/**
 * Fold or unfold the toggle (a toggle list's item, a flat list's toggle, or a toggle heading) at `pos`, as `toggleFold`
 * does the cursor's. A cursor inside what folds away moves to the end of the summary.
 */
export const toggleFoldAt =
  (pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    const summary = node?.firstChild;
    if (!key.getState(state) || !node || !summary || !isToggleAt(state.doc, pos)) return false;
    if (dispatch) {
      const tr = skipHistory(addEffects(state.tr, flipFold.of(pos)));
      const bodyFrom = pos + 1 + summary.nodeSize;
      const { from, to } = state.selection;
      // To the end of the summary's text, or the summary itself when it holds none (a divider).
      if (!isFolded(state, pos) && to > bodyFrom && from < pos + node.nodeSize) tr.setSelection(Selection.near(tr.doc.resolve(bodyFrom), -1));
      dispatch(tr);
    }
    return true;
  };

/** Whether the toggle at `pos` is folded. */
export const isFolded = (state: EditorState, pos: number) => !!key.getState(state)?.folded.has(pos);

/** The toggle whose summary holds the cursor: its position and node. */
export function summaryAt(state: EditorState) {
  const { $from } = state.selection;
  const node = blockOfFirstLine($from);
  return node && $from.parent.isTextblock && isToggleNode(node, $from.node(-2)) ? { pos: $from.before(-1), node } : null;
}

/**
 * Fold or unfold the toggle whose summary holds the cursor. ⌘Enter; move it with
 * `toggleFold.bind(keys)`.
 */
export const toggleFold = defineCommand({
  name: "toggleFold",
  keys: ["Mod-Enter"],
  priority: Priority.high,
  fallback: (state, dispatch) => {
    const summary = summaryAt(state);
    // In code, ⌘Enter is the code block's own (it leaves the block).
    if (!summary || isInCode(state.selection.$from)) return false;
    return toggleFoldAt(summary.pos)(state, dispatch);
  },
});

/** Words the arrow before a toggle's summary has, for people who can't see it. */
export interface ToggleLabels {
  /** The arrow's name, read with whether it is expanded. Default "Contents". */
  toggle: string;
}
