import { definePlugin, union } from "@editor-components/core";
import { keptPositions } from "@editor-components/core/internal";
import { type CommentsOptions, commentsListener, commentsPlugin, keptEnds } from "./comments";

export type { CommentAnchor, CommentRange } from "./anchor";
export {
  addComment,
  type CommentsOptions,
  type CommentsState,
  commentsAt,
  commentsOf,
  removeComment,
  setActiveComment,
  setComments,
} from "./comments";

/**
 * Comments anchored to ranges of text. The anchors are plugin state that maps through every
 * change; an anchor whose text is deleted collapses and is reported `orphaned`. The threads and
 * their storage are the app's: load its anchors with `setComments`, and store what this peer
 * changes from `onChange`.
 */
export function defineComments(options?: CommentsOptions) {
  return union(
    definePlugin(() => commentsPlugin()),
    commentsListener(options),
    keptPositions.of(keptEnds),
  );
}
