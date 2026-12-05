import { closeTrigger, openTrigger } from "@editor-components/extensions/trigger";
import { type Command, TextSelection } from "prosemirror-state";

/**
 * Put an emoji in as text and close the trigger menu. It replaces `range` if given, else an open
 * trigger and its query (`:smi`), else the selection. The emoji takes the marks of the text it joins.
 */
export const insertEmoji =
  (emoji: string, range?: { from: number; to: number }): Command =>
  (state, dispatch) => {
    if (!emoji) return false;
    const open = range ? null : openTrigger(state);
    const from = range?.from ?? open?.from ?? state.selection.from;
    const to = range?.to ?? (open ? state.selection.from : state.selection.to);
    const $from = state.doc.resolve(from);
    if (!$from.sameParent(state.doc.resolve(to)) || !$from.parent.inlineContent) return false;
    if (!dispatch) return true;
    const tr = state.tr.insertText(emoji, from, to);
    tr.setSelection(TextSelection.create(tr.doc, from + emoji.length));
    dispatch(closeTrigger(tr).scrollIntoView());
    return true;
  };
