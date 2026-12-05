import { definePlugin } from "@editor-components/core";
import { type CommentsOptions, commentsPlugin } from "./comments";

export {
  activeComment,
  addComment,
  type Comment,
  type CommentAnchor,
  type CommentsOptions,
  commentsAt,
  commentsOf,
  commentsPlugin,
  removeComment,
  setActiveComment,
  setComments,
} from "./comments";

/**
 * Comments anchored to ranges of text. The anchors are plugin state that maps through every
 * change; an anchor whose text is deleted collapses and is reported `orphaned`. The threads and
 * their storage are the app's: load anchors with `setComments`, and store them from `onChange`.
 */
export function defineComments(options?: CommentsOptions) {
  return definePlugin(() => commentsPlugin(options));
}
