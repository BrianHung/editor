import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineEmoji } from "@editor-components/emoji";
import { Editor } from "@editor-components/react";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { EmojiPickerButton } from "@/components/ui/emoji-picker";

const extension = union(defineBasicExtension(), defineEmoji());

export function EmojiDemo() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Type :smile: or :tad for the menu, or pick one from the button.</p><p></p>">
      <div className="flex w-full max-w-xl flex-col items-start gap-3">
        <Editor.Content aria-label="Emoji demo" className="min-h-16 w-full" />
        <EmojiPickerButton
          side="bottom"
          className="inline-flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent"
        >
          <EditorIcons.emoji className="size-4" />
        </EmojiPickerButton>
      </div>
      <EmojiMenu />
    </Editor.Root>
  );
}
