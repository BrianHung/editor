import type { EditorMode } from "@editor-components/core";
import { useState } from "react";
import { definePage, PageEditor } from "@/components/page-editor";
import { Button } from "@/components/ui/button";

const extension = definePage();

export function PageEditorViewMode() {
  const [mode, setMode] = useState<EditorMode>("view");
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <div className="pl-10 max-sm:pl-0">
        <Button variant="outline" size="sm" aria-pressed={mode === "edit"} onClick={() => setMode(mode === "edit" ? "view" : "edit")}>
          {mode === "edit" ? "Done" : "Edit"}
        </Button>
      </div>
      <PageEditor
        extension={extension}
        mode={mode}
        className="pl-10 max-sm:pl-0"
        aria-label="Release notes"
        defaultContent="<h2>Release notes</h2><p>In view mode the page reads like a document: no menus, handles or toolbar. Press Edit to change it.</p><ul><li><p>Faster search</p></li><li><p>Dark mode for embeds</p></li></ul>"
      />
    </div>
  );
}
