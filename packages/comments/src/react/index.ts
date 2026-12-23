import { type CommentRange, commentsOf, comments } from "@editor-components/comments";
import { rangeAnchor, useEditorState, useEditorView, type VirtualAnchor } from "@editor-components/react";
import { shallowEqual } from "@editor-components/react/utils";
import { useCallback, useMemo } from "react";

/** A comment's range with a way to find it on screen. */
export interface CommentRangeWithAnchor extends CommentRange {
  /** Its text's box, measured each time it is asked: a popover's `anchor`, or a margin thread's top. Null before the view mounts. */
  anchor: VirtualAnchor | null;
}

/** What `useComments` returns. */
export interface UseComments {
  /** Every comment, in the order they were added, orphaned ones included. */
  comments: readonly CommentRangeWithAnchor[];
  /** The active comment's id, or null. */
  active: string | null;
  /** Make a comment active, or none. */
  setActive: (id: string | null) => void;
  /** Remove a comment's anchor. Its thread is the app's to remove. */
  remove: (id: string) => void;
}

/**
 * The comments in the nearest `<Editor.Root>`, for a margin or a popover of your own. Re-renders
 * when an anchor moves or the active comment changes, not on every keystroke elsewhere.
 */
export function useComments(): UseComments {
  const view = useEditorView();
  const { comments: list, active } = useEditorState(commentsOf, shallowEqual);
  const anchored = useMemo(() => list.map((c) => ({ ...c, anchor: view ? rangeAnchor(view, c) : null })), [list, view]);
  const setActive = useCallback((id: string | null) => void (view && comments.setActive(id)(view.state, view.dispatch)), [view]);
  const remove = useCallback((id: string) => void (view && comments.remove(id)(view.state, view.dispatch)), [view]);
  return { comments: anchored, active, setActive, remove };
}
