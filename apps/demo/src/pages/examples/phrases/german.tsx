import { comments } from "@editor-components/comments";
import { phrases } from "@editor-components/core";
import { useState } from "react";
import { CommentPopover } from "@/components/comment-composer";
import { PageEditor } from "@/components/page-editor";
import { people } from "@/components/sample-data";
import { germanPhrases } from "./german-phrases";

// Added to the page editor's own extensions: comments, and one phrases record over them.
const extension = [comments(), phrases.of(germanPhrases)];
const MENTIONS = [{ name: "People", items: people }];

/** A page in German: one phrases record translates its handle, menus, toolbar and comment box. */
export function GermanPageDemo() {
  const [commenting, setCommenting] = useState(false);
  return (
    <PageEditor
      extensions={extension}
      defaultContent="<p>Ein Absatz auf Deutsch.</p><p></p>"
      aria-label="Seitentext"
      className="w-full max-w-xl pl-12"
      mentions={MENTIONS}
      onComment={() => setCommenting(true)}
    >
      <CommentPopover
        open={commenting}
        onOpenChange={setCommenting}
        onSend={(view) => comments.add(`comment-${crypto.randomUUID()}`)(view.state, view.dispatch)}
      />
    </PageEditor>
  );
}
