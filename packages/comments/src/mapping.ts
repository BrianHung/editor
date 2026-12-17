import { changedMapping, positionFinderOf } from "@editor-components/core/internal";
import type { EditorState, Transaction } from "prosemirror-state";
import { type CommentRange, comment, item, mapAnchor } from "./anchor";

/**
 * Map each anchor through a change (`changedMapping`, so a binding that replaces the whole document,
 * as y-prosemirror does, moves it as an edit would): text typed at either edge stays outside it. A
 * comment whose text is deleted is orphaned at the point where the text was. An undo that puts the
 * text back puts the anchor back from the journal (`recall`), not here.
 */
export function mapComments(tr: Transaction, comments: readonly CommentRange[]): readonly CommentRange[] {
  const mapping = changedMapping(tr);
  let changed = false;
  const next = comments.map((c) => {
    const mapped = mapAnchor(c, mapping);
    if (mapped.from === c.from && mapped.to === c.to) return c;
    changed = true;
    return comment(mapped);
  });
  return changed ? next : comments;
}

/**
 * The anchors after a binding's change (another peer's, or its own undo) where the binding found
 * their ends (`positionFinder`), rather than where `changedMapping` mapped them: as the change was
 * written, not as a diff reads it.
 */
export function foundAgain(tr: Transaction, state: EditorState, before: readonly CommentRange[], mapped: readonly CommentRange[]): readonly CommentRange[] {
  const find = positionFinderOf(tr, state);
  if (!find) return mapped;
  let changed = false;
  const next = mapped.map((c, i) => {
    const was = item(before, i);
    const from = find(was.from, 1);
    const to = find(was.to, -1);
    if (from === null || to === null || (from === c.from && Math.max(from, to) === c.to)) return c;
    changed = true;
    return comment({ id: c.id, from, to: Math.max(from, to) });
  });
  return changed ? next : mapped;
}
