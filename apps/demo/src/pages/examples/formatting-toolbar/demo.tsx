import { basicSetup } from "@editor-components/basic";
import { color } from "@editor-components/extensions/color";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { FormattingToolbar } from "@/components/ui/formatting-toolbar";
import { editorText } from "@/components/editor-text";

const extension = union(basicSetup(), editorText, color());

export function FormattingToolbarDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Select some of this text, then make it <strong>bold</strong>, <em>italic</em>, <s>struck through</s> or <code>code</code>, and give it a color.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-4">
        <FormattingToolbar className="w-fit rounded-lg border border-border bg-popover py-1 px-1 shadow-md" />
        <Editor.Content aria-label="Formatting toolbar demo" />
      </div>
    </Editor.Root>
  );
}
