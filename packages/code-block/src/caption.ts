import { Fragment, type Node, type NodeSpec, Slice } from "prosemirror-model";
import { type Command, type EditorState, Selection, TextSelection } from "prosemirror-state";
import { ReplaceAroundStep } from "prosemirror-transform";
import { defineCommand, Priority } from "@editor-components/core";
import { targetCodeBlock } from "./schema";
import { blockWidthOf } from "@editor-components/extensions/block-width";

/*
 * A code block's caption is a node: `code_caption`, the second child of a `code_figure` whose first
 * is the code, as a figure's `figcaption` follows what it captions. Its words are document text, so
 * they undo, sync and select as any other text does.
 */

/**
 * A code block with a caption under it: `<figure data-node="code_figure">`, the code and then the
 * caption. It is what sits on the page, so it takes the block's width (`layout`). Its sides isolate,
 * so Backspace and Delete never join the code or the caption with what is around them.
 */
export const codeFigureSpec: NodeSpec = {
  content: "code_block code_caption",
  group: "block",
  defining: true,
  isolating: true,
  parseDOM: [
    { tag: "figure[data-node=code_figure]" },
    // Anyone's figure of code: <figure><pre>…</pre><figcaption>…</figcaption></figure>.
    { tag: "figure", getAttrs: (dom) => (dom.querySelector(":scope > pre") && dom.querySelector(":scope > figcaption") ? null : false) },
  ],
  toDOM: () => ["figure", { "data-node": "code_figure" }, 0],
};

/** The words under a code block, in its figure: plain text, no marks. */
export const codeCaptionSpec: NodeSpec = {
  content: "text*",
  marks: "",
  isolating: true,
  parseDOM: [{ tag: "figcaption", context: "code_figure/" }],
  toDOM: () => ["figcaption", 0],
};

/** Whether a node is a code block's figure. */
const isFigure = (node: Node | null | undefined): node is Node => node?.type.name === "code_figure";

/** The figure around the code block at `pos`, by its position, or null when the block has no caption. */
export function figureAround(doc: Node, pos: number): { pos: number; node: Node } | null {
  const $pos = doc.resolve(pos);
  return $pos.depth > 0 && isFigure($pos.parent) ? { pos: $pos.before(), node: $pos.parent } : null;
}

/** The cursor at the end of the caption of the figure at `figure`. */
const inCaption = (doc: Node, figure: number) => {
  const node = doc.nodeAt(figure);
  return TextSelection.create(doc, figure + (node ? node.nodeSize - 2 : 1));
};

/** The cursor at the end of the code in the figure at `figure`. */
const inCode = (doc: Node, figure: number) => {
  const code = doc.nodeAt(figure + 1);
  return TextSelection.create(doc, figure + 1 + (code ? code.nodeSize - 1 : 1));
};

/**
 * Give the code block at `pos` (or the selection's) a caption, or take it away with null. A new
 * caption, which wraps the block in a figure, takes the cursor; the figure takes over the block's
 * width, and gives it back when the caption goes. The code is wrapped and lifted in place, as
 * prosemirror-transform's `wrap` and `lift` do, so positions in it (a comment, another peer's
 * cursor) stay. Fails when the caption is already that, or there is none to take away.
 */
export const setCodeCaption =
  (caption: string | null, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    const { code_figure: figureType, code_caption: captionType } = state.schema.nodes;
    if (!figureType || !captionType) return false;
    const figure = figureAround(state.doc, block.pos);
    if (caption === null) {
      if (!figure) return false;
      if (dispatch) {
        const end = figure.pos + figure.node.nodeSize;
        const wasInCaption = state.selection.$from.parent === figure.node.lastChild;
        // The figure's open and close, and the caption with them, go; the code between stays.
        const tr = state.tr.step(new ReplaceAroundStep(figure.pos, end, block.pos, block.pos + block.node.nodeSize, Slice.empty, 0));
        const layout = blockWidthOf(figure.node);
        if (layout !== null) tr.setNodeAttribute(figure.pos, "layout", layout);
        if (wasInCaption) tr.setSelection(Selection.near(tr.doc.resolve(figure.pos + block.node.nodeSize - 1), -1));
        dispatch(tr.scrollIntoView());
      }
      return true;
    }
    const words = caption ? state.schema.text(caption) : null;
    if (figure) {
      if (figure.node.lastChild?.textContent === caption) return false;
      if (dispatch) {
        const start = figure.pos + 1 + block.node.nodeSize + 1;
        dispatch(state.tr.replaceWith(start, figure.pos + figure.node.nodeSize - 2, words ?? []));
      }
      return true;
    }
    const $block = state.doc.resolve(block.pos);
    if (!$block.parent.canReplaceWith($block.index(), $block.index() + 1, figureType)) return false;
    if (dispatch) {
      // The width goes with the figure, which is what sits on the page.
      const layout = blockWidthOf(block.node);
      const tr = state.tr;
      if (layout !== null) tr.setNodeAttribute(block.pos, "layout", null);
      // A figure holding only the caption, opened around the code: the code goes in ahead of the caption.
      // Not a `structure` step, as `wrap`'s is: that promises the slice is only wrappers, and its
      // inverse, which takes the caption back out, would refuse to.
      const wrapper = new Slice(Fragment.from(figureType.create(layout === null ? null : { layout }, captionType.create(null, words))), 0, 0);
      const end = block.pos + block.node.nodeSize;
      tr.step(new ReplaceAroundStep(block.pos, end, block.pos, end, wrapper, 1));
      dispatch(tr.setSelection(inCaption(tr.doc, block.pos)).scrollIntoView());
    }
    return true;
  };

/**
 * ⌘⌥M. With no caption, start one and go to it. An empty caption is taken away. Otherwise go
 * between the code and its caption. Move its key with `toggleCodeCaption.keys(keys)`, or take it off
 * with `toggleCodeCaption.keys([])`.
 */
export const toggleCodeCaption = defineCommand({ name: "toggleCodeCaption", keys: ["Mod-Alt-m"], priority: Priority.high });

/** What `toggleCodeCaption` runs, for the selection's block. */
export const toggleSelectedCodeCaption: Command = toggleCaption();

/** `toggleCodeCaption` for the code block at `pos`. */
export const toggleCodeCaptionAt = (pos: number): Command => toggleCaption(pos);

function toggleCaption(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    const figure = figureAround(state.doc, block.pos);
    if (!figure) return setCodeCaption("", block.pos)(state, dispatch);
    const caption = figure.node.lastChild;
    if (!caption?.content.size) return setCodeCaption(null, block.pos)(state, dispatch);
    const there = state.selection.$from.parent === caption ? inCode(state.doc, figure.pos) : inCaption(state.doc, figure.pos);
    dispatch?.(state.tr.setSelection(there).scrollIntoView());
    return true;
  };
}

/** The figure the cursor's caption is in, with the cursor. */
function captionAtCursor(state: EditorState) {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if ($cursor?.parent.type.name !== "code_caption" || !isFigure($cursor.node(-1))) return null;
  return { $cursor, figure: $cursor.before(-1) };
}

/** Enter in a caption starts a line after the figure, taking the words after the cursor. */
export const leaveCodeCaption: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const paragraph = state.schema.nodes.paragraph;
  if ($from.parent.type.name !== "code_caption" || !$from.sameParent($to) || !paragraph) return false;
  if (dispatch) {
    const rest = $from.parent.content.cut($to.parentOffset);
    const tr = state.tr.delete($from.pos, $from.end());
    const after = tr.mapping.map($from.after(-1));
    tr.insert(after, paragraph.create(null, rest));
    dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
  }
  return true;
};

/**
 * Backspace at the start of a caption: an empty one is taken away, the cursor going back to the end
 * of the code; from one with words, the cursor goes back to the code.
 */
export const deleteCodeCaptionBackward: Command = (state, dispatch) => {
  const at = captionAtCursor(state);
  if (!at || at.$cursor.parentOffset > 0) return false;
  if (!at.$cursor.parent.content.size) return setCodeCaption(null, at.figure + 1)(state, dispatch);
  dispatch?.(state.tr.setSelection(inCode(state.doc, at.figure)).scrollIntoView());
  return true;
};

/** Escape in a caption goes back to the end of the code. */
export const leaveCaptionToCode: Command = (state, dispatch) => {
  const { $from } = state.selection;
  if ($from.parent.type.name !== "code_caption" || !isFigure($from.node(-1))) return false;
  dispatch?.(state.tr.setSelection(inCode(state.doc, $from.before(-1))).scrollIntoView());
  return true;
};

/**
 * Leave a caption for the end of its code: Escape. Move its key with `exitCodeCaption.keys(keys)`,
 * or take it off with `exitCodeCaption.keys([])`.
 */
export const exitCodeCaption = defineCommand({ name: "exitCodeCaption", keys: ["Escape"], priority: Priority.high });

/** ⌘Enter in code or its caption: a paragraph after the figure, for a code block that has one. */
export const exitCodeFigure: Command = (state, dispatch) => {
  const { $head } = state.selection;
  const paragraph = state.schema.nodes.paragraph;
  if ($head.depth < 2 || !isFigure($head.node(-1)) || !paragraph) return false;
  const after = $head.after(-1);
  const $after = state.doc.resolve(after);
  if (!$after.parent.canReplaceWith($after.index(), $after.index(), paragraph)) return false;
  if (dispatch) {
    const tr = state.tr.insert(after, paragraph.create());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
  }
  return true;
};
