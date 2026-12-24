"use client";

import { comments } from "@editor-components/comments";
import type { SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { flatList } from "@editor-components/extensions/flat-list";
import { heading } from "@editor-components/extensions/heading";
import { useState } from "react";
import { CommentPopover } from "@/components/comment-composer";
import { CommentThreads, type Threads } from "@/components/comment-threads";
import { commentOnBlock, pageSetup, PageEditor } from "@/components/page-editor";
import { people } from "@/components/sample-data";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { BubbleToolbar } from "@/components/ui/formatting-toolbar";
import { openLink } from "@/components/ui/link-popover";
import { MentionMenu } from "@/components/ui/mention-menu";
import { PageHeader } from "@/components/ui/page-header";
import { SlashMenu } from "@/components/ui/slash-menu";

const CONTENT = `<h1 data-node="title">Launch plan</h1><p>Try Markdown: <code>## </code>, <code>- </code>, <code>[] </code>, <code>&gt; </code>, <code>\`\`\`</code>.</p><p></p>`;

const setup = pageSetup({ title: "New page", placeholder: "Press / to insert blocks", mentions: { selectable: false }, lists: "flat" });

const extension = union(
  // ⌘⌥4 to ⌘⌥7 make a to-do, a bulleted or numbered item and a toggle, so Heading 4 gives up ⌘⌥4.
  heading.toggle({ level: 4 }).keys([]),
  flatList.toggle({ kind: "task" }).keys(["Mod-Alt-4"]),
  flatList.toggle({ kind: "bullet" }).keys(["Mod-Shift-8", "Mod-Alt-5"]),
  flatList.toggle({ kind: "ordered" }).keys(["Mod-Shift-7", "Mod-Alt-6"]),
  flatList.toggle({ kind: "toggle" }).keys(["Mod-Alt-7"]),
  // Comments as marks on their text, which follow it through edits; the threads are yours to keep.
  comments(),
);

const MENTIONS = [{ name: "People", items: people }];

/** A page you write docs in: blocks and Markdown, `/`, a block handle, a toolbar, `@` and `:`, toggles and comments. */
export function DocEditorDemo() {
  const [commenting, setCommenting] = useState(false);
  const [threads, setThreads] = useState<Threads>(() => new Map());
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const comment = () => setCommenting(true);
  // Your app stores each thread, by its comment's id.
  const post = (id: string, message: SentMessage) => setThreads((all) => new Map(all).set(id, [...(all.get(id) ?? []), { author: "Ada Lovelace", message }]));
  return (
    <div
      ref={setScroller}
      className="@container relative h-112 w-full overflow-y-auto [--editor-page-gutter:3rem] [&_[data-slot=page-header-body]:not([data-icon])]:pt-8"
    >
      <PageEditor.Root defaultContent={CONTENT} setup={setup} extension={extension}>
        <PageHeader />
        <PageEditor.Content className="pb-24" />
        <SlashMenu actions />
        <BlockHandle onComment={commentOnBlock(comment)} />
        <BubbleToolbar onLink={openLink} onComment={comment} />
        <MentionMenu sections={MENTIONS} dates />
        <EmojiMenu />
        <CommentPopover
          open={commenting}
          onOpenChange={setCommenting}
          onSend={(view, message) => {
            const id = `comment-${crypto.randomUUID()}`;
            if (comments.add(id)(view.state, view.dispatch)) post(id, message);
          }}
        />
        <CommentThreads threads={threads} onReply={post} container={scroller} drafting={commenting} />
        <PageEditor.Controls />
      </PageEditor.Root>
    </div>
  );
}
