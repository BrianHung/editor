import { plugin, union } from "@editor-components/core";

import {
  type CommentsOptions,
  activeListener,
  commentsListener,
  commentsPlugin,
  keptEnds,
  addComment,
  removeComment,
  setActiveComment,
  setComments,
  commentsAt,
} from "./comments";

export type { CommentAnchor, CommentRange } from "./comments";
export { type CommentsOptions, type CommentsState, commentsOf } from "./comments";

/**
 * Comments anchored to ranges of text. The anchors are plugin state that maps through every
 * change; an anchor whose text is deleted collapses and is reported `orphaned`. The threads and
 * their storage are the app's: load its anchors with `comments.set`, and store what this peer
 * changes from `onChange`.
 */
export function comments(options?: CommentsOptions) {
  return union(
    plugin.compute([], () => commentsPlugin()),
    commentsListener(options),
    options?.onActiveChange ? activeListener.of(options.onActiveChange) : union(),
    keptEnds,
  );
}

/**
 * Anchor a comment to `range`, the selection by default. An id already used moves to the new range.
 * Fails on an empty range; throws a `RangeError` for one outside the document or backwards.
 */
comments.add = addComment;

/** Remove a comment's anchor. */
comments.remove = removeComment;

/** Make a comment active (its text gets `data-active`), or none with null; `source` says why, for `onActiveChange`. */
comments.setActive = setActiveComment;

/**
 * Replace every anchor with the app's, as its storage has them now. `onChange` isn't called for
 * these. Anchors equal to the ones held keep them, so loading after every change costs nothing.
 * Throws a `RangeError` for an anchor outside the document.
 */
comments.set = setComments;

/** The comments whose text covers `pos`, its ends included; orphaned ones have no text, so never. */
comments.at = commentsAt;
