"use client";

import { comments } from "@editor-components/comments";
import type { SentMessage } from "@editor-components/composer";
import { keymap, Prec, union } from "@editor-components/core";
import { toggleList } from "@editor-components/extensions/flat-list";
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
import { StylePortal } from "@/components/ui/style-portal";

const CONTENT = `<h1 data-node="title">Launch plan</h1><p>Try Markdown: <code>## </code>, <code>- </code>, <code>[] </code>, <code>&gt; </code>, <code>\`\`\`</code>.</p><p></p>`;

const setup = pageSetup({ title: "New page", placeholder: "Press / to insert blocks", mentions: { selectable: false }, lists: "flat" });

const extension = union(
  Prec.high(
    keymap.of({
      "Mod-Alt-4": toggleList({ kind: "task" }),
      "Mod-Alt-5": toggleList({ kind: "bullet" }),
      "Mod-Alt-6": toggleList({ kind: "ordered" }),
      "Mod-Alt-7": toggleList({ kind: "toggle" }),
    }),
  ),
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
    <StylePortal style="notion">
      <div
        ref={setScroller}
        data-style="notion"
        className="style-notion @container relative h-[28rem] w-full overflow-y-auto [--editor-page-gutter:48px] [--editor-page-header-padding:32px] [--editor-page-icon-padding:32px]"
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
    </StylePortal>
  );
}
