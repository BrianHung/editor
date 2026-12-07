import { type Command, type EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import type { MentionAttrs } from "./schema";

/**
 * Put a mention in, followed by a space, in place of `range` (a completion's `@ad`) if given, else
 * the selection.
 */
export const insertMention =
  (attrs: MentionAttrs, range?: { from: number; to: number }): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.mention;
    if (!type) return false;
    const { from, to } = range ?? state.selection;
    const $from = state.doc.resolve(from);
    const $to = state.doc.resolve(to);
    if (!$from.sameParent($to) || $from.parent.type.spec.code || !$from.parent.canReplaceWith($from.index(), $to.indexAfter(), type)) return false;
    if (!dispatch) return true;
    const tr = state.tr.replaceWith(from, to, type.create(attrs));
    const after = tr.mapping.map(to);
    // One space after it, unless the text already has one.
    if (!tr.doc.resolve(after).nodeAfter?.text?.startsWith(" ")) tr.insertText(" ", after);
    tr.setSelection(TextSelection.create(tr.doc, after + 1));
    dispatch(tr.scrollIntoView());
    return true;
  };

/** The mention just before the cursor, if there is one. */
const mentionBefore = (state: EditorState) => {
  const { selection } = state;
  const before = selection.empty ? selection.$from.nodeBefore : null;
  return before?.type.name === "mention" ? before : null;
};

/** Backspace just after a mention selects it, so the next Backspace deletes it. */
export const selectMentionBefore = (): Command => (state, dispatch) => {
  const before = mentionBefore(state);
  if (!before) return false;
  const { selection } = state;
  if (dispatch) dispatch(state.tr.setSelection(NodeSelection.create(state.doc, selection.from - before.nodeSize)));
  return true;
};

/** Backspace just after a mention deletes it whole, in one press. */
export const deleteMentionBefore = (): Command => (state, dispatch) => {
  const before = mentionBefore(state);
  if (!before) return false;
  const { selection } = state;
  if (dispatch) dispatch(state.tr.delete(selection.from - before.nodeSize, selection.from).scrollIntoView());
  return true;
};

/**
 * Backspace just after a mention turns it back into its text, less the last character
 * (`@Ada Lovelac`). Follow it with autocomplete's `openCompletion()` to open the list on that text,
 * so the next pick replaces it.
 */
export const mentionBeforeToText = (): Command => (state, dispatch) => {
  const before = mentionBefore(state);
  if (!before) return false;
  const { selection } = state;
  if (dispatch) {
    const from = selection.from - before.nodeSize;
    const text = (before.type.spec.leafText?.(before) ?? before.attrs.label).slice(0, -1);
    const tr = state.tr.delete(from, selection.from);
    if (text) tr.insertText(text, from);
    dispatch(tr.scrollIntoView());
  }
  return true;
};
