import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineColor } from "@editor-components/extensions/color";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { FormattingToolbar } from "@/components/ui/formatting-toolbar";

const extension = union(defineBasicExtension(), defineColor());

export function FormattingToolbarDemo() {
  return (
    <Editor.Root
      extension={extension}
      defaultContent="<p>Select some of this text, then make it <strong>bold</strong>, <em>italic</em>, <s>struck through</s> or <code>code</code>, and give it a color.</p>"
    >
      <div className="flex w-full max-w-xl flex-col gap-4">
        <FormattingToolbar className="w-fit rounded-editor-menu border border-editor-menu-border bg-editor-menu-background py-(--editor-menu-padding-block) px-(--editor-menu-padding-inline) shadow-editor-menu" />
        <Editor.Content aria-label="Formatting toolbar demo" />
      </div>
    </Editor.Root>
  );
}
