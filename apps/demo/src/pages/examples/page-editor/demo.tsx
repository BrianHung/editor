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
  // Comment, in the toolbar and each block's menu, hands you the selection: anchor a thread to it
  // (`addComment` from @editor-components/comments) and open your composer.
  const [quoted, setQuoted] = useState<string | null>(null);
  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      <PageEditor
        extension={extension}
        className="pl-10"
        mentions={mentions}
        onComment={(view) => {
          const { from, to } = view.state.selection;
          setQuoted(view.state.doc.textBetween(from, to, " "));
        }}
        defaultContent="<h2>Launch plan</h2><p>Type <code>/</code> for blocks, or select text for the toolbar.</p><ul><li><p>Write the announcement</p></li><li><p>Record the demo</p></li></ul><p></p>"
      />
      {quoted && (
        <p data-slot="comment-on" className="pl-10 text-muted-foreground text-sm">
          Comment on “{quoted}”
        </p>
      )}
    </div>
  );
}
