import { addComment, commentsOf, defineComments } from "@editor-components/comments";
import { type EditorMode, modeOf, union } from "@editor-components/core";
import { useCommand, useEditorState } from "@editor-components/react";
import { acceptAllChanges, changesOf, defineSuggestions, rejectAllChanges } from "@editor-components/review";
import { Toolbar } from "@editor-components/toolbar/react";
import { useEffect, useId, useState } from "react";
import { BubbleToolbar, toolbarButton } from "@/components/ui/formatting-toolbar";
import { openLink } from "@/components/ui/link-popover";
import { definePage, PageEditor } from "@/components/ui/page-editor";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { MentionMenu } from "@/components/ui/mention-menu";
import { SlashMenu } from "@/components/ui/slash-menu";
import { Button } from "@/components/ui/button";

const MODES: { mode: EditorMode; label: string }[] = [
  { mode: "edit", label: "Editing" },
  { mode: "suggest", label: "Suggesting" },
  { mode: "comment", label: "Commenting" },
  { mode: "view", label: "Viewing" },
];

const extension = union(definePage(), defineSuggestions(), defineComments());

let next = 0;

/** The toolbar's Comment: anchors a comment to the selected text. The only button in the comment mode. */
function CommentButton() {
  return (
    <Toolbar.Button render={<Button variant="ghost" />} aria-label="Comment" className={toolbarButton} command={addComment(`comment-${++next}`)} keepsDocument>
      Comment
    </Toolbar.Button>
  );
}

/** How many comments and suggestions the page has, with Accept all and Reject all for the suggestions while editing. */
function Status({ mode }: { mode: EditorMode }) {
  const run = useCommand();
  const comments = useEditorState((state) => commentsOf(state).comments.filter((c) => !c.orphaned).length);
  const suggestions = useEditorState((state) => changesOf(state).length);
  return (
    <div className="flex min-h-8 items-center gap-3 text-sm text-muted-foreground" data-slot="modes-status">
      <span>
        {comments} {comments === 1 ? "comment" : "comments"}, {suggestions} {suggestions === 1 ? "suggestion" : "suggestions"}
      </span>
      {mode === "edit" && suggestions > 0 && (
        <>
          <button type="button" className="rounded-md border px-2 py-0.5 text-foreground" onClick={() => run(acceptAllChanges)}>
            Accept all
          </button>
          <button type="button" className="rounded-md border px-2 py-0.5 text-foreground" onClick={() => run(rejectAllChanges)}>
            Reject all
          </button>
        </>
      )}
    </div>
  );
}

/** Tells the host a mode a part switched to: the block menu's Suggest edits. */
function FollowMode({ onMode }: { onMode: (mode: EditorMode) => void }) {
  const mode = useEditorState(modeOf);
  useEffect(() => onMode(mode), [mode, onMode]);
  return null;
}

/** One page in each mode a shared document offers: editing, suggesting, commenting and viewing. */
export function ModesDemo() {
  const [mode, setMode] = useState<EditorMode>("edit");
  const name = useId();
  return (
    <div className="flex w-full max-w-xl flex-col gap-4">
      <fieldset className="flex flex-wrap gap-1 rounded-lg border p-1 text-sm" aria-label="Mode">
        {MODES.map((m) => (
          <label key={m.mode} className="cursor-pointer rounded-md px-3 py-1 has-checked:bg-muted has-checked:font-medium">
            <input type="radio" name={name} value={m.mode} checked={mode === m.mode} onChange={() => setMode(m.mode)} className="sr-only" />
            {m.label}
          </label>
        ))}
      </fieldset>
      <PageEditor.Root
        extension={extension}
        mode={mode}
        defaultContent='<h2>Launch plan</h2><p>Switch modes above. Viewing reads, selects and copies; commenting adds a comment to selected text; suggesting keeps your edits as suggestions; editing changes the page.</p><div data-node="checklist_item" data-checked="false"><div data-slot="checklist-text">Write the announcement</div></div><p>Read the <a href="https://prosemirror.net">ProseMirror guide</a> first.</p><p></p>'
      >
        <PageEditor.Content className="pl-10" aria-label="Page in modes" />
        <SlashMenu />
        <MentionMenu dates />
        <BlockHandle suggestEdits />
        <EmojiMenu />
        <BubbleToolbar onLink={openLink} actions={<CommentButton />} />
        <PageEditor.Controls />
        <Status mode={mode} />
        <FollowMode onMode={setMode} />
      </PageEditor.Root>
    </div>
  );
}
