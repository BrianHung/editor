import { MentionMenu } from "@/components/ui/mention-menu";
import { PageEditor } from "@/components/page-editor";

export function PageEditorDemo() {
  return (
    <PageEditor
      className="w-full max-w-xl pl-10"
      defaultContent="<h2>Launch plan</h2><p>Type <code>/</code> for blocks, or select text for the toolbar.</p><ul><li><p>Write the announcement</p></li><li><p>Record the demo</p></li></ul><p></p>"
    >
      {/* `@` for a day: @today, @tomorrow, @next friday, @dec 25. */}
      <MentionMenu dates />
    </PageEditor>
  );
}
