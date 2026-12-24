import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { find } from "@editor-components/find";
import { Editor, useEditorView } from "@editor-components/react";
import { Button } from "@/components/ui/button";
import { FindBar, findHighlights } from "@/components/ui/find-bar";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, find());

// Opens find and leaves focus to the find field, as ⌘F in the text does
function FindButton() {
  const view = useEditorView();
  return (
    <Button variant="outline" size="sm" onClick={() => view && find.open(view.state, view.dispatch)}>
      Find ⌘F
    </Button>
  );
}

export function FindDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>The editor keeps the text. The text keeps its marks. Find every match of a word, then replace one or all of them.</p>"
    >
      <div className="flex w-full max-w-xl flex-col items-start gap-4">
        <Editor.Content aria-label="Find demo" className={`${findHighlights} w-full pt-20`} />
        <FindButton />
      </div>
      <FindBar />
    </Editor.Root>
  );
}
