// The comment demos as the docs show them side by side: each with its look's text, which an app gets by
// installing that look (`npx shadcn add @editor/linear-issue`), so the code shown stays an app's.
import { message as linear } from "@/registry/styles/linear/message-composer-extension";
import { message as notion } from "@/registry/styles/notion/message-composer-extension";
import { LinearCommentDemo, NotionCommentDemo } from "@/pages/examples/comment-composer/demo";

export const LinearComment = () => <LinearCommentDemo text={linear} />;
export const NotionComment = () => <NotionCommentDemo text={notion} />;
