import { insertParagraph, sequence } from "@editor-components/core";
import { setTextblockType } from "@editor-components/extensions/block-types";
import type { Command, EditorState } from "prosemirror-state";
import { Fragment, Slice } from "prosemirror-model";
import { Selection, TextSelection } from "prosemirror-state";
import { ReplaceAroundStep } from "prosemirror-transform";
import { normalizeLanguage } from "./languages";
import { figureAround } from "./caption";
import { isCodeBlock, targetCodeBlock } from "./schema";

/** One level of indent in code: two spaces. */
const INDENT = "  ";

/** Make the selected blocks code, in no language: ⌘⌥C. Set one with `setCodeLanguage(language)`. */
export const setCodeBlock: Command = setTextblockType("code_block");

/** Set the language of the code block at `pos`, or the selection's. Fails when it has that language. */
export const setCodeLanguage =
  (language: string, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    const normal = normalizeLanguage(language);
    if (!block || block.node.attrs.language === normal) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "language", normal));
    return true;
  };

/** Where each line the selection touches starts, as positions in the document; null outside code. */
function lineStarts(state: EditorState): number[] | null {
  const { $from, $to, to } = state.selection;
  if (!isCodeBlock($from.parent) || !$from.sameParent($to)) return null;
  const text = $from.parent.textContent;
  const start = $from.start();
  const first = $from.parentOffset === 0 ? 0 : text.lastIndexOf("\n", $from.parentOffset - 1) + 1;
  const starts = [start + first];
  // A line counts once the selection reaches into it: one that ends just after a line break leaves
  // the next line alone, as in VS Code.
  for (let i = text.indexOf("\n", $from.parentOffset); i !== -1 && start + i + 1 < to; i = text.indexOf("\n", i + 1)) {
    starts.push(start + i + 1);
  }
  return starts;
}

/**
 * Tab in code indents two spaces: at the cursor when nothing is selected, or at the start of each
 * selected line.
 */
export const indentCode: Command = (state, dispatch) => {
  const starts = lineStarts(state);
  if (!starts) return false;
  if (!dispatch) return true;
  const tr = state.tr;
  if (state.selection.empty) tr.insertText(INDENT);
  else for (const at of starts.reverse()) tr.insertText(INDENT, at);
  dispatch(tr.scrollIntoView());
  return true;
};

/** Shift+Tab takes up to one indent off each line it touches. */
export const outdentCode: Command = (state, dispatch) => {
  const starts = lineStarts(state);
  if (!starts) return false;
  const end = state.selection.$from.end();
  const cuts = starts.map((at) => ({ at, spaces: /^ {1,2}/.exec(state.doc.textBetween(at, Math.min(at + INDENT.length, end)))?.[0].length ?? 0 }));
  // Shift+Tab is taken in code even with nothing to take off, so focus stays on the page.
  if (dispatch && cuts.some((cut) => cut.spaces)) {
    const tr = state.tr;
    for (const { at, spaces } of cuts.reverse()) if (spaces) tr.delete(at, at + spaces);
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/** Enter in code starts the next line at the same indent as the one it leaves. */
export const newlineKeepingIndent: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!isCodeBlock($from.parent) || !$from.sameParent($to)) return false;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  const indent = /^[ \t]*/.exec(before.slice(before.lastIndexOf("\n") + 1))?.[0] ?? "";
  dispatch?.(state.tr.insertText(`\n${indent}`).scrollIntoView());
  return true;
};

/**
 * Enter on a second blank line at the end of a code block leaves it: the blank lines go, and a
 * paragraph starts after the block (after its figure, when it has a caption).
 */
export const leaveAfterBlankLines: Command = (state, dispatch, view) => {
  const { $from, empty } = state.selection;
  const block = $from.parent;
  if (!empty || !isCodeBlock(block) || $from.parentOffset !== block.content.size || !block.textContent.endsWith("\n\n")) return false;
  const end = $from.pos;
  const dropBlankLines: Command = (s, d) => (d?.(s.tr.delete(end - 2, end)), true);
  // After the block, or after its figure when it has a caption, wherever the lines dropped leave its end.
  const paragraphAfter: Command = (s, d, v) => {
    const { $from } = s.selection;
    return insertParagraph($from.depth > 1 && $from.node(-1).type.name === "code_figure" ? $from.after(-1) : $from.after())(s, d, v);
  };
  return sequence(dropBlankLines, paragraphAfter)(state, dispatch, view);
};

/**
 * Backspace at the very start of a code block turns it into a paragraph, keeping its text. A
 * captioned block comes out of its figure to do so, its caption, if it has text, the paragraph after.
 */
export const codeBlockToParagraph: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  const paragraph = state.schema.nodes.paragraph;
  if (!$cursor || $cursor.parentOffset > 0 || !isCodeBlock($cursor.parent) || !paragraph) return false;
  const code = $cursor.parent;
  const figure = figureAround(state.doc, $cursor.before());
  const { pos, node } = figure ?? { pos: $cursor.before(), node: code };
  const $block = state.doc.resolve(pos);
  if (!$block.parent.canReplaceWith($block.index(), $block.index() + 1, paragraph)) return false;
  if (dispatch) {
    const tr = state.tr;
    if (figure) {
      // The figure, less the code block, which stays as it is (the gap), so text typed in it meanwhile stays.
      const caption = node.lastChild?.content.size ? Fragment.from(paragraph.create(null, node.lastChild.content)) : Fragment.empty;
      tr.step(new ReplaceAroundStep(pos, pos + node.nodeSize, pos + 1, pos + 1 + code.nodeSize, new Slice(caption, 0, 0), 0));
    }
    tr.setBlockType(pos, pos + code.nodeSize, paragraph);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView());
  }
  return true;
};

/** Delete the selection's code block, with its caption, putting the cursor in the block that takes its place. */
export const deleteCodeBlock: Command = deleteCode();

/** Delete the code block at `pos`, as `deleteCodeBlock` does the selection's. */
export const deleteCodeBlockAt = (pos: number): Command => deleteCode(pos);

function deleteCode(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block) return false;
    if (dispatch) {
      // A captioned block goes with its figure, which would otherwise be refilled with an empty one.
      const { pos: at, node } = figureAround(state.doc, block.pos) ?? block;
      const tr = state.tr.delete(at, at + node.nodeSize);
      dispatch(tr.setSelection(Selection.near(tr.doc.resolve(Math.min(at, tr.doc.content.size)))).scrollIntoView());
    }
    return true;
  };
}
