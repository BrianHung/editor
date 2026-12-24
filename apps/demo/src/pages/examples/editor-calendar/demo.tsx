import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import { useState } from "react";
import { EditorCalendar } from "@/components/ui/editor-calendar";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText);

/** A calendar beside the text: a picked day goes in at the cursor. */
function DayPicker() {
  const view = useEditorView();
  const [day, setDay] = useState<Date | undefined>();
  const pick = (picked: Date | undefined) => {
    setDay(picked);
    if (!view || !picked) return;
    const before = view.state.selection.$from.nodeBefore?.text ?? "";
    const space = before && !before.endsWith(" ") ? " " : "";
    view.dispatch(view.state.tr.insertText(space + picked.toLocaleDateString(undefined, { dateStyle: "medium" })));
    view.focus();
  };
  return <EditorCalendar mode="single" selected={day} onSelect={pick} className="w-fit rounded-lg border border-border" />;
}

export function CalendarDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Due:</p>">
      <div className="flex w-full max-w-xl flex-col gap-4">
        <DayPicker />
        <Editor.Content aria-label="Calendar demo" />
      </div>
    </Editor.Root>
  );
}
