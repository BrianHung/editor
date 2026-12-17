import type { Command } from "@editor-components/core";
import { isInCode } from "@editor-components/core/internal";
import { InputRule } from "prosemirror-inputrules";
import type { NodeType, Schema } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { enterMathIn, mathEditModeOf } from "./editing";

/**
 * TeX between dollar signs, as Pandoc and most Markdown math reads it: the opening `$` has no
 * backslash, word character or digit before it and no space after it (so `US$5`, `\$` and
 * `$ 5` stay text); the closing one, the `$` being typed, has no space or backslash before it (so
 * "$5 and $10" stays text). The source holds no `$`.
 */
const source = String.raw`([^\s$\\]|[^\s$][^$]*[^\s$\\])`;
const opening = String.raw`(?<![\\$\w])`;
const single = new RegExp(String.raw`${opening}\$${source}\$$`);
const double = new RegExp(String.raw`${opening}\$\$${source}\$\$$`);

/**
 * Whether a rule's match is plain text the person typed: all of it in one line, none of it code or
 * inside another node, and not after an open backtick. The input-rules plugin reads the line's text with an equation's source in
 * it, so a match can reach across an equation, or into a code span, without this.
 */
function plainText(state: EditorState, start: number, end: number, typed: string) {
  const $start = state.doc.resolve(start);
  if (isInCode($start) || end > $start.end()) return false;
  let plain = true;
  $start.parent.nodesBetween(start - $start.start(), end - $start.start(), (node) => {
    if (!node.isText || node.marks.some((mark) => mark.type.spec.code)) plain = false;
    return false;
  });
  if (!plain || state.doc.textBetween(start, end) + typed.slice(-1) !== typed) return false;
  // After an odd number of backticks the dollar signs are in a code span still being typed.
  return (state.doc.textBetween($start.start(), start, null, "\ufffc").split("`").length - 1) % 2 === 0;
}

const inlineRule = (regexp: RegExp, type: NodeType) =>
  new InputRule(
    regexp,
    (state, match, start, end) => {
      const $start = state.doc.resolve(start);
      const source = match[1];
      if (!source || !plainText(state, start, end, match[0]) || !$start.parent.canReplaceWith($start.index(), $start.index(), type)) return null;
      // The rule fires on the closing `$`, which isn't in the document yet; `end` is where it would go.
      return state.tr.replaceWith(start, end, type.create(null, state.schema.text(source))).scrollIntoView();
    },
    { inCode: false, inCodeMark: false },
  );

/** `$x^2$` or `$$x^2$$`, closed in a line, becomes inline math with the source between the dollar signs. */
export const inlineMathRules = (schema: Schema) => {
  const type = schema.nodes.math_inline;
  return type ? [inlineRule(double, type), inlineRule(single, type)] : [];
};

/** The line the cursor is in, where it starts, if it holds just `$$` and can become a block equation. */
function mathLine(state: EditorState): { from: number; type: NodeType } | null {
  const type = state.schema.nodes.math_block;
  const { $from, empty } = state.selection;
  if (!type || !empty || $from.depth === 0 || isInCode($from) || !$from.parent.isTextblock) return null;
  if ($from.parent.textContent !== "$$" || $from.parentOffset !== $from.parent.content.size) return null;
  const $line = state.doc.resolve($from.before());
  return $line.parent.canReplaceWith($line.index(), $line.index() + 1, type) ? { from: $from.before(), type } : null;
}

/** Replace the `$$` line with an open block equation. */
function blockFromLine(state: EditorState, { from, type }: { from: number; type: NodeType }) {
  // The `$$` goes, then the line changes type, so Backspace right after (undoing these steps) leaves
  // the cursor after the `$$` it puts back.
  const tr = state.tr.delete(from + 1, state.selection.from).setBlockType(from + 1, from + 1, type);
  return enterMathIn(tr, from, "start", mathEditModeOf(state));
}

/** `$$` and a space on an empty line becomes a block equation, open for editing. */
export const blockMathRule = () =>
  new InputRule(
    /^\$\$\s$/,
    (state) => {
      const line = mathLine(state);
      return line && blockFromLine(state, line);
    },
    { inCode: false, inCodeMark: false },
  );

/** Enter on a line of just `$$` makes it a block equation, open for editing. */
export const blockMathOnEnter: Command = (state, dispatch) => {
  const line = mathLine(state);
  if (!line) return false;
  dispatch?.(blockFromLine(state, line).scrollIntoView());
  return true;
};
