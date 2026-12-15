import { markdownOf } from "@editor-components/markdown";
import { useEditorState } from "@editor-components/react";
import { useEffect, useState } from "react";
import { definePage, PageEditor } from "@/components/page-editor";

const extension = definePage();
const initial = "<h3>Weekly notes</h3><p>Edit this page; the app keeps it as <strong>Markdown</strong>.</p><ul><li><p>Ship the beta</p></li></ul>";

/** Hands the app the page as Markdown each time its text changes, not on every selection. */
function SaveAsMarkdown({ onSave }: { onSave: (markdown: string) => void }) {
  const doc = useEditorState((state) => state.doc);
  const markdown = useEditorState(markdownOf);
  useEffect(() => onSave(markdown.serialize(doc)), [doc, markdown, onSave]);
  return null;
}

export function PageEditorSavedMarkdown() {
  const [saved, setSaved] = useState("");
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <PageEditor extension={extension} className="pl-10 max-sm:pl-0" aria-label="Weekly notes" defaultContent={initial}>
        <SaveAsMarkdown onSave={setSaved} />
      </PageEditor>
      <pre data-slot="saved-markdown" className="ml-10 overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">
        {saved}
      </pre>
    </div>
  );
}
