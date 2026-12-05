import { defineBasicExtension } from "@editor-components/extensions";
import { Editor } from "@editor-components/react";
import { BubbleToolbar, FormattingToolbar } from "@/components/ui/formatting-toolbar";

const extension = defineBasicExtension();

export function FormattingToolbarDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Select some of this text, then make it <strong>bold</strong>, <em>italic</em>, <s>struck through</s> or <code>code</code>.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-4">
        <FormattingToolbar className="w-fit rounded-editor-menu border border-editor-menu-border bg-editor-menu-background p-(--editor-menu-padding) shadow-editor-menu" />
        <Editor.Content aria-label="Formatting toolbar demo" />
      </div>
      <BubbleToolbar />
    </Editor.Root>
  );
}
