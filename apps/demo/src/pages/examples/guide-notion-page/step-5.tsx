"use client";

import { page, PageEditor } from "@/components/page-editor";
import { people } from "@/components/sample-data";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { openLink } from "@/components/ui/link-popover";
import { MentionMenu } from "@/components/ui/mention-menu";
import { PageHeader } from "@/components/ui/page-header";
import { SlashMenu } from "@/components/ui/slash-menu";
import { StylePortal } from "@/components/ui/style-portal";

const CONTENT = `<h1 data-node="title">Launch plan</h1><p>Try Markdown: <code>## </code>, <code>- </code>, <code>[] </code>, <code>&gt; </code>, <code>\`\`\`</code>.</p><p></p>`;

// Every block a page has, and the Markdown that makes each, with a title as the first line.
// A mention is one character to the caret: the arrows step over it rather than select it.
const extension = page({ title: "New page", placeholder: "Press / to insert blocks", mentions: { selectable: false } });

// `@` offers days first, then each section: here your workspace's people.
const MENTIONS = [{ name: "People", items: people }];

/** Step 5: `@` mentions people and dates, and `:` finds emoji. */
export function NotionPageStep5() {
  return (
    <StylePortal style="notion">
      <div
        data-style="notion"
        className="style-notion @container relative h-[28rem] w-full overflow-y-auto [--editor-page-gutter:48px] [--editor-page-header-padding:32px] [--editor-page-icon-padding:32px]"
      >
        <PageEditor.Root defaultContent={CONTENT} extension={extension}>
          <PageHeader />
          <PageEditor.Content className="pb-24" />
          <SlashMenu actions />
          <BlockHandle />
          <BubbleToolbar onLink={openLink} />
          <MentionMenu sections={MENTIONS} dates />
          <EmojiMenu />
          <PageEditor.Controls />
        </PageEditor.Root>
      </div>
    </StylePortal>
  );
}
