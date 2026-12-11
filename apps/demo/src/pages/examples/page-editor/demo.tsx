import { PageEditor } from "@/components/page-editor";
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

export function PageEditorDemo() {
  return (
    <PageEditor
      className="w-full max-w-xl pl-10"
      mentions={mentions}
      defaultContent="<h2>Launch plan</h2><p>Type <code>/</code> for blocks, or select text for the toolbar.</p><ul><li><p>Write the announcement</p></li><li><p>Record the demo</p></li></ul><p></p>"
    />
  );
}
