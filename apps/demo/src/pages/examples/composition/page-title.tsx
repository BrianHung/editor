import { isComposingKey } from "@editor-components/core";
import { useEditorView } from "@editor-components/react";
import { TextSelection } from "prosemirror-state";
import { useState } from "react";
import { openLink } from "@/components/ui/link-popover";
import { definePage, PageEditor } from "@/components/page-editor";
import { BlockHandle } from "@/components/ui/block-handle";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { SlashMenu } from "@/components/ui/slash-menu";

// No title node: the title is the app's, kept beside the document rather than in it.
const extension = definePage();

/** The app's title field, above the text: Enter or ↓ at its end goes on into the text. */
function TitleField({ title, onTitle }: { title: string; onTitle: (title: string) => void }) {
  const view = useEditorView();
  return (
    <input
      aria-label="Title"
      placeholder="Untitled"
      value={title}
      onChange={(e) => onTitle(e.target.value)}
      onKeyDown={(e) => {
        const end = e.currentTarget.selectionStart === title.length;
        if (!view || isComposingKey(e.nativeEvent) || !(e.key === "Enter" || (e.key === "ArrowDown" && end))) return;
        e.preventDefault();
        view.dispatch(view.state.tr.setSelection(TextSelection.atStart(view.state.doc)));
        view.focus();
      }}
      className="w-full bg-transparent pl-10 font-bold text-3xl tracking-tight outline-none placeholder:text-muted-foreground/50"
    />
  );
}

export function PageWithAppTitle() {
  const [title, setTitle] = useState("Launch plan");
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <PageEditor.Root extension={extension} defaultContent="<p>The title above is the app's own field, not a node in the page.</p><p></p>">
        <TitleField title={title} onTitle={setTitle} />
        <PageEditor.Content className="pl-10" />
        <SlashMenu />
        <BlockHandle />
        <BubbleToolbar onLink={openLink} />
        <PageEditor.Controls />
      </PageEditor.Root>
      <p data-slot="page-title-status" className="pl-10 text-muted-foreground text-sm">
        The app saves the title as “{title || "Untitled"}”.
      </p>
    </div>
  );
}
