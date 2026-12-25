import { Command, plugin, Prec, type Extension } from "@editor-components/core";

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
  openCommentThread,
  threadOpened,
} from "./comments";

export type { CommentAnchor, CommentRange } from "./comments";
export { type CommentsOptions, type CommentsState, commentsOf } from "./comments";

/**
 * Comments anchored to ranges of text. The anchors are plugin state that maps through every
 * change; an anchor whose text is deleted collapses and is reported `orphaned`. The threads and
 * their storage are the app's: load its anchors with `comments.set`, and store what this peer
 * changes from `onChange`.
 */
export function comments(options?: CommentsOptions): Extension {
  return [
    plugin.compute([], () => commentsPlugin()),
    commentsListener(options),
    activeListener(options?.onActiveChange),
    keptEnds,
    openThread.handler.of(openCommentThread),
  ];
}

const openThread = Command.define({ name: "openCommentThread", keys: ["Alt-Enter"], prec: Prec.default });

/**
 * Anchor a comment to `range`, the selection by default. An id already used moves to the new range.
 * Fails on an empty range; throws a `RangeError` for one outside the document or backwards.
 */
comments.add = addComment;

/** Remove a comment's anchor. */
comments.remove = removeComment;

/**
 * Make a comment active (its text gets `data-active`), or none with null; `source` says why, for
 * `onActiveChange`. A click in a comment's text makes it active, and so does moving the cursor into
 * it by the keyboard; moving out of every comment, by either, makes none active.
 */
comments.setActive = setActiveComment;

/**
 * Open the thread of the comment the cursor is in, Alt-Enter by default: it becomes active, and
 * `comments.threadOpened` tells its thread to take focus. Rebind with `comments.openThread.keys([…])`.
 */
comments.openThread = openThread;

/** An event with the comment's id, as `comments.openThread` opens its thread: `useEffectListener(comments.threadOpened, focusReply)`. */
comments.threadOpened = threadOpened;

/**
 * Replace every anchor with the app's, as its storage has them now. `onChange` isn't called for
 * these. Anchors equal to the ones held keep them, so loading after every change costs nothing.
 * Throws a `RangeError` for an anchor outside the document.
 */
comments.set = setComments;

/** The comments whose text covers `pos`, its ends included; orphaned ones have no text, so never. */
comments.at = commentsAt;
