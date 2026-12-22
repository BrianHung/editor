"use client";

import { page, PageEditor } from "@/components/page-editor";
import { PageHeader } from "@/components/ui/page-header";
import { SlashMenu } from "@/components/ui/slash-menu";
import { StylePortal } from "@/components/ui/style-portal";

const CONTENT = `<h1 data-node="title">Launch plan</h1><p>Try Markdown: <code>## </code>, <code>- </code>, <code>[] </code>, <code>&gt; </code>, <code>\`\`\`</code>.</p><p></p>`;

// Every block a page has, and the Markdown that makes each, with a title as the first line.
const extension = page({ title: "New page", placeholder: "Press / to insert blocks" });

/** Step 2: `/` lists every block, and actions such as colors. */
export function NotionPageStep2() {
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
        </PageEditor.Root>
      </div>
    </StylePortal>
  );
}
