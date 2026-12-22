import { addComment, comments } from "@editor-components/comments";
import { phrases, union } from "@editor-components/core";
import { page, PageEditor } from "@/components/page-editor";
import { people } from "@/components/sample-data";
import { germanPhrases } from "./german-phrases";

// The page editor's own extension, with one phrases record over it.
const extension = union(page(), comments(), phrases.of(germanPhrases));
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
      onCommentSend={(view) => addComment(`comment-${crypto.randomUUID()}`)(view.state, view.dispatch)}
    />
  );
}
