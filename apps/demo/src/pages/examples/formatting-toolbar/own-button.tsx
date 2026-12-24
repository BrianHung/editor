import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { Toolbar } from "@editor-components/toolbar/react";

import type { Command } from "@editor-components/core";
import { FormattingToolbar, ListButtons, MarkButtons, toolbarButton, ToolbarSeparator } from "@/components/ui/formatting-toolbar";
import { Button } from "@/components/ui/button";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText);

/** The app's own command: the selected text in capitals. With nothing selected it can't run, so its button is disabled. */
const uppercase: Command = (state, dispatch) => {
  const { from, to, empty } = state.selection;
  if (empty) return false;
  dispatch?.(state.tr.insertText(state.doc.textBetween(from, to).toUpperCase(), from, to));
  return true;
};

export function ToolbarWithOwnButton() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Select a word, then make it bold, italic, code, or capitals, or make the line a list.</p>">
      <div className="flex w-full max-w-xl flex-col gap-4">
        <FormattingToolbar className="w-fit rounded-lg border border-border bg-popover p-1 shadow-md">
          <MarkButtons marks={["strong", "em", "code"]} />
          <ToolbarSeparator />
          <ListButtons />
          <ToolbarSeparator />
          <Toolbar.Button render={<Button variant="ghost" />} aria-label="Capitals" command={uppercase} className={toolbarButton}>
            Aa
          </Toolbar.Button>
        </FormattingToolbar>
        <Editor.Content aria-label="Formatting toolbar with a button of the app's" />
      </div>
    </Editor.Root>
  );
}
