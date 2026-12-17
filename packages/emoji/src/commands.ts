import { TextSelection } from "prosemirror-state";
import type { Command } from "@editor-components/core";

/**
 * Put an emoji in as text, in place of `range` (a `:` completion's query) if given, else the
 * selection. The emoji takes the marks of the text it joins.
 */
export const insertEmoji =
  (emoji: string, range?: { from: number; to: number }): Command =>
  (state, dispatch) => {
    if (!emoji) return false;
    const { from, to } = range ?? state.selection;
    const $from = state.doc.resolve(from);
    if (!$from.sameParent(state.doc.resolve(to)) || !$from.parent.inlineContent) return false;
    if (!dispatch) return true;
    const tr = state.tr.insertText(emoji, from, to);
    tr.setSelection(TextSelection.create(tr.doc, from + emoji.length));
    dispatch(tr.scrollIntoView());
    return true;
  };
