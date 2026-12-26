import { composer } from "@editor-components/composer";
import { comments } from "@editor-components/comments";
import { useState } from "react";
import { CommentPopover } from "@/components/comment-composer";
import { pageSetup, PageEditor } from "@/components/page-editor";
import { providers } from "@/lib/embed-providers";
import type { MentionSection } from "@/components/ui/mention-menu";

// `@` offers days first (@today, @next friday, @dec 25), then these people and pages.
const mentions: MentionSection[] = [
  {
    name: "People",
    items: [
      { id: "ada", kind: "person", label: "Ada Lovelace", detail: "Engineering" },
      { id: "grace", kind: "person", label: "Grace Hopper", detail: "Compilers" },
    ],
  },
  {
    name: "Pages",
    items: [
      { id: "roadmap", kind: "page", label: "Roadmap", icon: "🗺️" },
      { id: "notes", kind: "page", label: "Meeting notes", icon: "📓" },
    ],
  },
];

// Links from these sites embed; the package names none. Comments keep their text highlighted.
const setup = pageSetup({ embeds: { providers } });
const extension = comments();

export function PageEditorDemo() {
  // Comment, in the toolbar and each block's menu, opens the box under the text; sending hands you
  // the comment with the text still selected, anchored here to it with `comments.add`, which keeps the
  // text highlighted through every edit. Your app keeps the thread under the same id.
  const [commenting, setCommenting] = useState(false);
  const [comment, setComment] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      <PageEditor
        setup={setup}
        extensions={extension}
        className="pl-10 max-sm:pl-0"
        mentions={mentions}
        onComment={() => setCommenting(true)}
        defaultContent="<h2>Launch plan</h2><p>Type <code>/</code> for blocks, or select text for the toolbar.</p><ul><li><p>Write the announcement</p></li><li><p>Record the demo</p></li></ul><p></p>"
      >
        <CommentPopover
          open={commenting}
          onOpenChange={setCommenting}
          onSend={(view, { doc }) => {
            const { from, to } = view.state.selection;
            setComment(`Comment on “${view.state.doc.textBetween(from, to, " ")}”: ${composer.messageText(doc)}`);
            comments.add(crypto.randomUUID())(view.state, view.dispatch);
            setCount((n) => n + 1);
          }}
        />
      </PageEditor>
      {comment && (
        <p className="flex gap-2 pl-10 text-muted-foreground text-sm max-sm:pl-0">
          <span data-slot="comment-count" className="flex-none font-medium">
            {count} {count === 1 ? "comment" : "comments"}
          </span>
          <span data-slot="comment-on">{comment}</span>
        </p>
      )}
    </div>
  );
}
