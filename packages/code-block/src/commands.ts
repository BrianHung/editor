// A code block's commands: making and leaving one, indenting, wrapping, its caption and its language.
import { Command, enter, type Extension, Prec, keymap, insertParagraph } from "@editor-components/core";
import { setBlockTypeKeepingAttrs } from "@editor-components/extensions/block-types";
import { Fragment, type ResolvedPos, Slice } from "prosemirror-model";
import { type EditorState, Selection, TextSelection } from "prosemirror-state";
import { normalizeCodeLanguage } from "./languages";
import { setCaptionOn, toggleCaptionOn, figureAround } from "./caption";
import { ReplaceAroundStep } from "prosemirror-transform";
import { codeBlockAttrsOf, isCodeBlock, targetCodeBlock } from "./node";

/** `codeBlock.setCaption`: the caption of the code block at `pos`, or the selection's. */
export const setCodeCaption =
  (caption: string | null, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    return !!block && setCaptionOn(block, caption)(state, dispatch);
  };

export const toggleCaption =
  (pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    return !!block && toggleCaptionOn(block)(state, dispatch);
  };

/** What `codeBlock.toggleCaption` runs, for the selection's block. */
export const toggleSelectedCodeCaption: Command = toggleCaption();

/** `codeBlock.toggleCaption` for the code block at `pos`. */
export const toggleCodeCaptionAt = (pos: number): Command => toggleCaption(pos);

export const INDENT = "  ";

export const setCodeBlock = Command.define({ name: "setCodeBlock", keys: ["Mod-Alt-c"], prec: Prec.default });

/** What `codeBlock.set` runs: `codeBlock` adds it as its handler. */
export const makeCodeBlock: Command = setBlockTypeKeepingAttrs("code_block");

/**
 * Leave the code for a paragraph after it (after its figure, from a caption): ⌘Enter, ProseMirror's
 * `exitCode`. Move its key with `codeBlock.exit.keys(keys)`, or take it off with `codeBlock.exit.keys([])`.
 */
export const exitCodeBlock = Command.define({ name: "exitCodeBlock", keys: ["Mod-Enter"], prec: Prec.default });

export const setCodeLanguage =
  (language: string, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    const normal = normalizeCodeLanguage(language);
    if (!block || codeBlockAttrsOf(block.node).language === normal) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "language", normal));
    return true;
  };

/** Where each line the selection touches starts, as positions in the document; null outside code. */
export function lineStarts(state: EditorState): number[] | null {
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

export const indentWith =
  (unit: string, atCaret: boolean): Command =>
  (state, dispatch) => {
    const starts = lineStarts(state);
    if (!starts) return false;
    if (dispatch) {
      const tr = state.tr;
      if (atCaret && state.selection.empty) tr.insertText(unit);
      else for (const at of starts.reverse()) tr.insertText(unit, at);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Tab in code indents by `unit`: at the cursor when nothing is selected, or at the start of each selected line. */
export const indentCodeWith = (unit: string): Command => indentWith(unit, true);

export const indentCodeLines = (unit: string): Command => indentWith(unit, false);

/** Tab in code indents two spaces. */
export const indentCode: Command = indentCodeWith(INDENT);

/** Shift+Tab takes up to one indent of `unit` off each line it touches: a tab, or up to as many spaces. */
export const outdentCodeWith =
  (unit: string): Command =>
  (state, dispatch) => {
    const starts = lineStarts(state);
    if (!starts) return false;
    const end = state.selection.$from.end();
    const indent = unit === "\t" ? /^\t/ : new RegExp(`^ {1,${unit.length}}`);
    const cuts = starts.map((at) => ({ at, spaces: indent.exec(state.doc.textBetween(at, Math.min(at + unit.length, end)))?.[0].length ?? 0 }));
    // Shift+Tab is taken in code even with nothing to take off, so focus stays on the page.
    if (dispatch && cuts.some((cut) => cut.spaces)) {
      const tr = state.tr;
      for (const { at, spaces } of cuts.reverse()) if (spaces) tr.delete(at, at + spaces);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Shift+Tab takes up to one indent of two spaces off each line it touches. */
export const outdentCode: Command = outdentCodeWith(INDENT);

/** Enter in code starts the next line at the same indent as the one it leaves. */
export const newlineKeepingIndent: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!isCodeBlock($from.parent) || !$from.sameParent($to)) return false;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  const indent = /^[ \t]*/.exec(before.slice(before.lastIndexOf("\n") + 1))?.[0] ?? "";
  dispatch?.(state.tr.insertText(`\n${indent}`).scrollIntoView());
  return true;
};

/** Where a paragraph after the code block at `$pos` goes: after its figure, when it has a caption. */
export const afterCode = ($pos: ResolvedPos) => ($pos.depth > 1 && $pos.node(-1).type.name === "code_figure" ? $pos.after(-1) : $pos.after());

/** Delete the `count` characters before the cursor. */
export const dropBefore =
  (count: number): Command =>
  (state, dispatch) => {
    const end = state.selection.from;
    dispatch?.(state.tr.delete(end - count, end));
    return true;
  };

/**
 * A paragraph after the cursor's code block, read from the state it is given: earlier steps moved the
 * block's end. An empty one already there takes the caret instead, as the line a fence leaves does.
 */
export const paragraphAfter: Command = (state, dispatch, view) => {
  const after = afterCode(state.selection.$from);
  const next = state.doc.resolve(after).nodeAfter;
  if (next?.type.name !== "paragraph" || next.content.size > 0) return insertParagraph(after)(state, dispatch, view);
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, after + 1)).scrollIntoView());
  return true;
};

/** Leave the code block from its end, dropping the `count` characters before the cursor, for a paragraph after it. */
export const leaveDropping = (count: number): Command => Command.sequence(dropBefore(count), paragraphAfter);

/** The code block the cursor is at the end of, or null. */
export function atCodeEnd(state: EditorState) {
  const { $from, empty } = state.selection;
  return empty && isCodeBlock($from.parent) && $from.parentOffset === $from.parent.content.size ? $from.parent : null;
}

/**
 * Enter on a second blank line at the end of a code block leaves it: the blank lines go, and a
 * paragraph starts after the block (after its figure, when it has a caption).
 */
export const exitCodeAfterBlankLines: Command = (state, dispatch, view) => {
  // Blank as it shows: a new line keeps the indent of the one before.
  const blank = /\n[ \t]*\n[ \t]*$/.exec(atCodeEnd(state)?.textContent ?? "");
  return !!blank && leaveDropping(blank[0].length)(state, dispatch, view);
};

/**
 * Enter on a last line of only ```` ``` ```` leaves the code block, as a closing fence ends one in
 * Markdown: the fence goes, and a paragraph starts after the block, or, in a block that held only
 * the fence, takes its place.
 */
export const exitCodeAfterFence: Command = (state, dispatch, view) => {
  const fence = /(?:^|\n)[ \t]*```$/.exec(atCodeEnd(state)?.textContent ?? "");
  if (!fence) return false;
  return (fence.index === 0 ? Command.sequence(dropBefore(fence[0].length), codeBlockToParagraph) : leaveDropping(fence[0].length))(state, dispatch, view);
};

/**
 * ↓ on the last line of a code block that ends the document starts a paragraph after it: there is
 * nowhere else for the caret to go, and a gap cursor can't follow text.
 */
export const exitCodeBelow: Command = (state, dispatch, view) => {
  const { $head, empty } = state.selection;
  if (!empty || !isCodeBlock($head.parent) || $head.parent.textContent.includes("\n", $head.parentOffset)) return false;
  // The block itself, not its figure: a caption below takes the caret.
  const after = $head.after();
  if (after !== state.doc.content.size || (view && !view.endOfTextblock("down"))) return false;
  return insertParagraph(after)(state, dispatch, view);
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

/** Delete the code block at `pos`, as `codeBlock.remove` does the selection's. */
export const deleteCodeBlockAt = (pos: number): Command => deleteCode(pos);

export function deleteCode(pos?: number): Command {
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

export const setCodeWrap =
  (wrap: boolean, pos?: number): Command =>
  (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    if (!block || codeBlockAttrsOf(block.node).wrap === wrap) return false;
    dispatch?.(state.tr.setNodeAttribute(block.pos, "wrap", wrap));
    return true;
  };

/** Wrap the long lines of the selection's code block, or let them scroll again. */
export const toggleCodeWrap: Command = toggleWrap();

/** Wrap the long lines of the code block at `pos`, or let them scroll again. */
export const toggleCodeWrapAt = (pos: number): Command => toggleWrap(pos);

export function toggleWrap(pos?: number): Command {
  return (state, dispatch) => {
    const block = targetCodeBlock(state, pos);
    return !!block && setCodeWrap(!codeBlockAttrsOf(block.node).wrap, block.pos)(state, dispatch);
  };
}

/*
 * Ways out of a code block from the keyboard, each beside `codeBlock()`, whose Enter is
 * always a new line: `union(codeBlock(), exitCodeOnTripleEnter(), exitCodeOnArrowDown())`.
 */

export const exitCodeOnTripleEnter = (): Extension => Prec.high(enter.handler.of(exitCodeAfterBlankLines));

export const exitCodeOnClosingFence = (): Extension => Prec.high(enter.handler.of(exitCodeAfterFence));

export const exitCodeOnArrowDown = (): Extension => keymap.of({ ArrowDown: exitCodeBelow });
