import { useState } from "react";
import { definePage, PageEditor } from "@/components/page-editor";
import { providers } from "@/components/ui/embed-providers";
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

// Links from these sites embed; the package names none.
const extension = definePage({ embeds: { providers } });

export function PageEditorDemo() {
  // Comment, in the toolbar and each block's menu, opens a box under the text; sending hands you
  // the comment with the text still selected: anchor a thread to it (`addComment` from @editor-components/comments).
  const [comment, setComment] = useState<string | null>(null);
  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      <PageEditor
        extension={extension}
        className="pl-10 max-sm:pl-0"
        mentions={mentions}
        onCommentSend={(view, { text }) => {
          const { from, to } = view.state.selection;
          setComment(`Comment on “${view.state.doc.textBetween(from, to, " ")}”: ${text}`);
        }}
        defaultContent="<h2>Launch plan</h2><p>Type <code>/</code> for blocks, or select text for the toolbar.</p><ul><li><p>Write the announcement</p></li><li><p>Record the demo</p></li></ul><p></p>"
      />
      {comment && (
        <p data-slot="comment-on" className="pl-10 text-muted-foreground text-sm">
          {comment}
        </p>
      )}
    </div>
  );
}
