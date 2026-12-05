import { closeTrigger, openTrigger, reopenTrigger } from "@editor-components/extensions/trigger";
import { type Command, NodeSelection, TextSelection } from "prosemirror-state";
import type { MentionAttrs } from "./schema";

/**
 * Put a mention in, followed by a space, and close the trigger menu. It replaces `range` if given,
 * else an open trigger and its query (`@ad`), else the selection.
 */
export const insertMention =
  (attrs: MentionAttrs, range?: { from: number; to: number }): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.mention;
    if (!type) return false;
    const open = range ? null : openTrigger(state);
    const from = range?.from ?? open?.from ?? state.selection.from;
    const to = range?.to ?? (open ? state.selection.from : state.selection.to);
    const $from = state.doc.resolve(from);
    const $to = state.doc.resolve(to);
    if (!$from.sameParent($to) || $from.parent.type.spec.code || !$from.parent.canReplaceWith($from.index(), $to.indexAfter(), type)) return false;
    if (!dispatch) return true;
    const tr = state.tr.replaceWith(from, to, type.create(attrs));
    const after = tr.mapping.map(to);
    // One space after it, unless the text already has one.
    if (!tr.doc.resolve(after).nodeAfter?.text?.startsWith(" ")) tr.insertText(" ", after);
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    dispatch(closeTrigger(tr).scrollIntoView());
    return true;
  };

/** Backspace just after a mention selects it, so the next Backspace deletes it. */
export const selectMentionBefore = (): Command => (state, dispatch) => {
  const { selection } = state;
  const before = selection.empty ? selection.$from.nodeBefore : null;
  if (before?.type.name !== "mention") return false;
  if (dispatch) dispatch(state.tr.setSelection(NodeSelection.create(state.doc, selection.from - before.nodeSize)));
  return true;
};

/** Backspace just after a mention deletes it whole, in one press, as Notion's does. */
export const deleteMentionBefore = (): Command => (state, dispatch) => {
  const { selection } = state;
  const before = selection.empty ? selection.$from.nodeBefore : null;
  if (before?.type.name !== "mention") return false;
  if (dispatch) dispatch(state.tr.delete(selection.from - before.nodeSize, selection.from).scrollIntoView());
  return true;
};

/**
 * Backspace just after a mention turns it back into its text, less the last character, and opens
 * its menu again on that text (`@Ada Lovelac`), so the next pick replaces it.
 */
export const mentionToText = (): Command => (state, dispatch) => {
  const { selection } = state;
  const before = selection.empty ? selection.$from.nodeBefore : null;
  if (before?.type.name !== "mention") return false;
  if (dispatch) {
    const from = selection.from - before.nodeSize;
    const text = (before.type.spec.leafText?.(before) ?? before.attrs.label).slice(0, -1);
    const tr = state.tr.delete(from, selection.from);
    if (text) tr.insertText(text, from);
    dispatch(reopenTrigger(tr, from).scrollIntoView());
  }
  return true;
};
