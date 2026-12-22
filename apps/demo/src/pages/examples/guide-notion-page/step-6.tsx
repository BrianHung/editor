"use client";

import { keymap, Prec, union } from "@editor-components/core";
import { toggleList } from "@editor-components/extensions/flat-list";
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

const extension = union(
  // Flat lists: an item of any kind holds any blocks, so a toggle can fold a callout, a code block or a heading.
  page({ title: "New page", placeholder: "Press / to insert blocks", mentions: { selectable: false }, lists: "flat" }),
  // ⌘⌥4 to ⌘⌥7 make a to-do, a bullet, a number and a toggle. The page binds ⌘⌥4 to Heading 4; Prec.high puts these first.
  Prec.high(
    keymap.of({
      "Mod-Alt-4": toggleList({ kind: "task" }),
      "Mod-Alt-5": toggleList({ kind: "bullet" }),
      "Mod-Alt-6": toggleList({ kind: "ordered" }),
      "Mod-Alt-7": toggleList({ kind: "toggle" }),
    }),
  ),
);

const MENTIONS = [{ name: "People", items: people }];

/** Step 6: toggles that fold any block, callouts, and the keys that make them. */
export function NotionPageStep6() {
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
