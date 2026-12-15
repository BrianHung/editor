import { openLink } from "@/components/ui/link-popover";
import { definePage, PageEditor } from "@/components/page-editor";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { MentionMenu } from "@/components/ui/mention-menu";
import { PageHeader, PageSettingsMenu } from "@/components/ui/page-header";
import { SlashMenu } from "@/components/ui/slash-menu";

// A title as the page's first node, and its cover, icon and typeface as the document's own settings.
const extension = definePage({ title: "Untitled" });

export function PageHeaderDemo() {
  return (
    // A 560px column under a 180px cover; the icon keeps 80px of room, and a wide block takes the whole frame.
    <div className="relative w-full max-w-3xl [--editor-page-content-width:560px] [--editor-page-cover-height:180px] [--editor-page-gutter:24px] [--editor-page-header-padding:48px] [--editor-page-icon-padding:80px] [--editor-page-wide-width:100%]">
      <PageEditor.Root
        extension={extension}
        defaultContent="<h1 data-node='title'>Field notes</h1><p>Point at the title for Add icon and Add cover. The ⋯ menu sets the typeface and the text's size.</p><p></p>"
      >
        {/* The header goes just before the text, so it shares the page's grid. */}
        <PageHeader />
        <PageEditor.Content className="w-full pb-10" />
        <SlashMenu />
        <MentionMenu dates />
        <BlockHandle />
        <EmojiMenu />
        <BubbleToolbar onLink={openLink} />
        <PageEditor.Controls />
        <PageSettingsMenu className="absolute top-2 right-2 z-10" />
      </PageEditor.Root>
    </div>
  );
}
