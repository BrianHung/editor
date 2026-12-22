import { comments } from "@editor-components/comments";
import { phrases, union } from "@editor-components/core";
import { PageEditor } from "@/components/page-editor";
import { people } from "@/components/sample-data";
import { germanPhrases } from "./german-phrases";

// Added to the page editor's own extensions: comments, and one phrases record over them.
const extension = union(comments(), phrases.of(germanPhrases));
const MENTIONS = [{ name: "People", items: people }];

/** A page in German: one phrases record translates its handle, menus, toolbar and comment box. */
export function GermanPageDemo() {
  return (
    <PageEditor
      extension={extension}
      defaultContent="<p>Ein Absatz auf Deutsch.</p><p></p>"
      aria-label="Seitentext"
      className="w-full max-w-xl pl-12"
      mentions={MENTIONS}
      onCommentSend={(view) => comments.add(`comment-${crypto.randomUUID()}`)(view.state, view.dispatch)}
    />
  );
}
