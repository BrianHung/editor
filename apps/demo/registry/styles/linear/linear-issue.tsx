// linear's copy of registry/blocks/linear-issue/linear-issue.tsx, written by `npm run build:styles` from it and registry/styles/linear.ts: edit those.
"use client";

import { codeBlock } from "@editor-components/code-block";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import type { EmojiKeywords } from "@editor-components/emoji";
import { Editor } from "@editor-components/react";
import { type ComponentProps, type ReactNode, useState } from "react";
import { SFEllipsis } from "sf-symbols-lib/monochrome/SFEllipsis";
import { SFFaceSmiling } from "sf-symbols-lib/monochrome/SFFaceSmiling";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFStar } from "sf-symbols-lib/monochrome/SFStar";
import { CommentComposer } from "@/registry/styles/linear/comment-composer";
import { Message, messageView } from "@/registry/styles/linear/message";
import { message } from "@/registry/styles/linear/message-composer";
import { pageSetup, PageEditor } from "@/registry/styles/linear/page-editor";
import { BlockHandle } from "@/registry/styles/linear/block-handle";
import { palette, StylePortal } from "@/components/ui/color-palette";
import { EmojiMenu } from "@/registry/styles/linear/emoji-menu";
import { EmojiPickerButton } from "@/registry/styles/linear/emoji-picker";
import { EditorTooltipProvider } from "@/registry/styles/linear/editor-tooltip";
import { UserAvatar as Avatar } from "@/registry/styles/linear/user-avatar";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";
import { LinearMenus, linearMentionView } from "@/registry/styles/linear/linear-menus";
import { LinearToolbar, linearKeys } from "@/registry/styles/linear/linear-toolbar";
import "@/registry/blocks/linear-issue/linear.css";

// The description's and the comment box's `/` and `@` menus are Linear's own (LinearMenus); `> ` makes a quote,
// Enter on two blank lines at a code block's end leaves it, and Backspace leaves a heading that opens the description one.
// A quote goes on line by line until an empty one, as Linear's does.
// A code block starts as plain text, made by ``` and a space, which it takes, as Linear's is.
const issueSetup = pageSetup({
  blockSelection: false,
  blockquote: { trigger: ">", enter: "continue" },
  blockKeys: { keepFirstHeading: true },
  codeBlock: { defaultLanguage: "", fenceOn: "space" },
  palette,
});
const issueDescription = union(codeBlock.exitOnTripleEnter(), linearMentionView, linearKeys);

/** The faces Linear's `:` list offers first, in its order (`:smi` shows these twelve), and a word it finds one by that the data lacks. */
const EMOJI_RANK = [
  "smiley",
  "smile",
  "slightly_smiling_face",
  "grinning",
  "sweat_smile",
  "wink",
  "blush",
  "smirk",
  "smile_cat",
  "smirk_cat",
  "smiley_cat",
  "smiling_imp",
];
const EMOJI_KEYWORDS: EmojiKeywords = { wink: ["smile"] };

// Linear's comment keys: ⌘Enter sends, Enter (and Shift+Enter) starts a line.
const commentExtension = union(composer(), linearMentionView, linearKeys, composer.sendOnModEnter(), composer.newLineOnEnter(), message());
/** A sent comment, drawn as it was written: the box's nodes and marks, mentions and code. */
const commentView = union(linearMentionView, messageView());

// The page's colors are the style's tokens (linear.css), but for the panel behind them.
const TITLE = "cn-linear-issue-title text-popover-foreground";
const MUTED = "cn-linear-issue-muted text-foreground/77.5 dark:text-foreground/62";
const DIVIDER = "cn-linear-issue-divider border-border";
const CARD_SHADOW =
  "shadow-[0_3px_6px_-2px_--alpha(var(--color-black)/2%),0_1px_1px_--alpha(var(--color-black)/4%)] dark:shadow-[0_0.5px_1px_1px_--alpha(var(--color-black)/30%)]";
const BODY = "text-[15px] leading-6 font-[450] tracking-[-0.1px]";
/** The comments' column: 612px from 640px up, 8px further out than the description's. */
const WIDE = "@min-[640px]:-ms-2 @min-[640px]:w-[612px]";

const DESCRIPTION =
  "<p>The editor menus should open where the caret is, and keys go to the menu while it's open.</p><ul><li><p>Slash menu</p></li><li><p>Mentions, with <code>@</code></p></li></ul>";

/** A comment as the issue keeps it: its document, as the comment box sent it (`doc.toJSON()`). */
type Comment = { id: number; author: string; color: string; time: string; content: Record<string, unknown> };

/** A comment written before the page loaded: one paragraph. */
const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

const COMMENTS: Comment[] = [
  {
    id: 1,
    author: "Grace Hopper",
    color: "#f97316",
    time: "2d ago",
    content: paragraph("Repro'd on Safari 18: the menu opened under the toolbar when the page was scrolled. Flipping it fixes it."),
  },
  { id: 2, author: "Alan Turing", color: "#22c55e", time: "1d ago", content: paragraph("Nice catch. Shipping the fix with the next release.") },
];

/**
 * A Linear issue: the breadcrumb, the title, the description with Linear's `/` and `@` menus, its
 * toolbar and keys, the activity with its comments and a comment box (⌘Enter sends), and the
 * properties beside it from 900px. It fills its parent and lays out by its own width.
 */
export function LinearIssue({ className, ...props }: Omit<ComponentProps<"div">, "children">) {
  return (
    <StylePortal look="linear" palette={palette}>
      <EditorTooltipProvider delay={450}>
        <div
          data-slot="linear-issue"
          data-style="linear"
          className={cn("style-linear @container flex min-h-0 flex-1 flex-col font-sans text-foreground bg-background", className)}
          {...props}
        >
          <Breadcrumb />
          <div className="flex min-h-0 flex-1">
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-10 [scrollbar-width:none] @min-[640px]:px-[53.5px]">
              <div className="mx-auto max-w-[596px] pt-10 @min-[640px]:pt-[59.8px]">
                <h1 className={`font-semibold text-[24px] leading-[38.4px] tracking-[-0.1px] ${TITLE}`}>Menus open at the caret</h1>
                <Description />
                <Activity />
              </div>
            </div>
            <Properties />
          </div>
        </div>
      </EditorTooltipProvider>
    </StylePortal>
  );
}

function Description() {
  return (
    <>
      <div className={`mt-6 ${BODY}`}>
        <PageEditor.Root defaultContent={DESCRIPTION} setup={issueSetup} extension={issueDescription}>
          <PageEditor.Content aria-label="Issue description" />
          <BlockHandle palette={palette} />
          {/* Linear's `:` list: twelve rows, found by name and keyword, in its order. */}
          <EmojiMenu limit={12} matchBy="search" rank={EMOJI_RANK} keywords={EMOJI_KEYWORDS} />
          <LinearToolbar />
          <PageEditor.Controls mediaBreakout={false} />
          <LinearMenus />
          {/* Inside the editor, so a picked emoji goes into the description. */}
          <div className="mt-[26px] -ms-1.5 flex h-7 items-center gap-1">
            <EmojiPickerButton aria-label="Add emoji" side="bottom" className="flex size-7 items-center justify-center rounded-full">
              <SFFaceSmiling size={14} />
            </EmojiPickerButton>
            <span aria-hidden className="flex size-7 items-center justify-center rounded-full">
              <SFPaperclip size={14} />
            </span>
          </div>
        </PageEditor.Root>
      </div>
      <div className="mt-[27.7px] -ms-1.5 flex h-6 w-fit items-center gap-1.5 rounded-full pe-3 ps-1.5 font-medium text-[12px]" aria-hidden>
        <SFPlus size={11} /> Add sub-issues
      </div>
      <div className="cn-linear-issue-description mt-[14.3px] h-px bg-border" />
    </>
  );
}

function Activity() {
  const [comments, setComments] = useState(COMMENTS);
  const send = ({ doc }: SentMessage) =>
    setComments((cs) => [...cs, { id: Date.now(), author: "Ada Lovelace", color: "#5e6ad2", time: "just now", content: doc.toJSON() }]);
  return (
    <>
      <div className="mt-[22.3px] flex h-[23px] items-center">
        <h2 className={`font-semibold text-[15px] leading-[23px] ${TITLE}`}>Activity</h2>
        <div className={`ms-auto flex items-center gap-1 font-medium text-[12px] ${MUTED}`} aria-hidden>
          <span className="flex h-8 items-center rounded-full px-3">Unsubscribe</span>
          <Avatar name="Ada Lovelace" size={20} color="#5e6ad2" fontSize={9} />
        </div>
      </div>
      <div className={`mt-[23.7px] flex h-[16.8px] items-center gap-2 font-medium text-[12px] leading-[16.8px] ${MUTED}`}>
        <Avatar name="Katherine Johnson" size={16} color="#8b5cf6" fontSize={7} />
        <span>
          <span className="cn-linear-issue-activity text-foreground">Katherine Johnson</span> created the issue · 3mo ago
        </span>
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {comments.map((c) => (
          <article
            key={c.id}
            className={`rounded-[8px] border-[0.5px] px-4 py-3 border-border/70 bg-card cn-linear-issue-activity-article ${WIDE} ${CARD_SHADOW}`}
          >
            <header className="flex h-5 items-center gap-2">
              <Avatar name={c.author} size={20} color={c.color} fontSize={9} />
              <span className={`font-medium text-[13px] ${TITLE}`}>{c.author}</span>
              <span className={`font-[450] text-[13px] ${MUTED}`}>{c.time}</span>
            </header>
            <Message extension={commentView} content={c.content} className={`mt-2 ${BODY}`} />
          </article>
        ))}
      </div>
      <div className={`mt-4 ${WIDE} ${BODY}`}>
        <Editor.Root extension={commentExtension}>
          <CommentComposer
            placeholder="Leave a comment…"
            onSend={send}
            layout="row"
            leading={<Avatar name="Ada Lovelace" size={20} color="#5e6ad2" fontSize={9} />}
            actions={
              <span className="me-2 flex size-6 items-center justify-center" aria-hidden>
                <SFPaperclip size={14} />
              </span>
            }
          >
            <LinearMenus />
          </CommentComposer>
        </Editor.Root>
      </div>
    </>
  );
}

function Breadcrumb() {
  return (
    <div className={`flex h-11 shrink-0 items-center gap-2 border-b-[0.5px] pe-3 ps-[21px] font-medium text-[13px] leading-4 ${DIVIDER}`} aria-hidden>
      {/* Narrow, the team and view go and the identifier stays whole: only the title truncates. */}
      <span className="flex shrink-0 items-center gap-2 whitespace-nowrap @max-[480px]:hidden">
        <span className="flex size-[18px] items-center justify-center rounded-[5px] bg-amber-600/98.5 font-semibold text-[10px] text-white">A</span>
        <span>Atlas</span>
        <EditorIcons.chevronRight className={cn("size-[9px]", MUTED)} />
        <span>Issues</span>
        <EditorIcons.chevronRight className={cn("size-[9px]", MUTED)} />
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={`shrink-0 whitespace-nowrap ${MUTED}`}>ENG-482</span>
        <span className="truncate">Menus open at the caret</span>
      </span>
      <span className={`ms-1 shrink-0 ${MUTED}`}>
        <SFStar size={13} />
      </span>
      <span className={`shrink-0 ${MUTED}`}>
        <SFEllipsis size={13} />
      </span>
    </div>
  );
}

function Prop({ children, muted = false }: { children: ReactNode; muted?: boolean | undefined }) {
  return (
    <div className="flex h-8 items-center">
      <span className={`-ms-1.5 flex h-7 items-center gap-1.5 rounded-full pe-2.5 ps-1.5 font-medium text-[13px] ${muted ? MUTED : ""}`}>{children}</span>
    </div>
  );
}

function Properties() {
  return (
    <aside aria-hidden className={`hidden w-[281.5px] shrink-0 border-s-[0.5px] px-4 pt-4 @min-[900px]:block ${DIVIDER}`}>
      <div className={`mb-1 flex h-8 items-center font-medium text-[13px] ${MUTED}`}>Properties</div>
      <Prop>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
          <circle cx="7" cy="7" r="6" className="stroke-foreground/77.5 dark:stroke-foreground/62 cn-linear-issue-properties-circle" strokeWidth="1.5" />
        </svg>
        Todo
      </Prop>
      <Prop muted>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
          <rect x="1" y="8" width="3" height="4" rx="1" opacity=".5" />
          <rect x="5.5" y="5" width="3" height="7" rx="1" opacity=".5" />
          <rect x="10" y="2" width="3" height="10" rx="1" opacity=".5" />
        </svg>
        Set priority
      </Prop>
      <Prop muted>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
          <circle cx="7" cy="7" r="6" strokeDasharray="2 1.6" />
          <circle cx="7" cy="5.6" r="1.8" />
          <path d="M3.8 11c.7-1.4 1.8-2.1 3.2-2.1s2.5.7 3.2 2.1" />
        </svg>
        Assign
      </Prop>
      <div className={`mt-5 mb-1 flex h-8 items-center font-medium text-[13px] ${MUTED}`}>Labels</div>
      <div className="-mx-2 flex h-8 items-center gap-2.5 rounded-[6px] px-2 font-medium text-[13px]">
        <span className="flex h-6 items-center gap-1.5 rounded-full border-[0.5px] px-2 text-[12px] border-border/70 cn-linear-issue-properties">
          <span className="size-2 rounded-full bg-red-600/67 dark:bg-red-400/89" />
          Bug
        </span>
        <SFPlus size={11} className={MUTED} />
      </div>
      <div className={`mt-5 mb-1 flex h-8 items-center font-medium text-[13px] ${MUTED}`}>Project</div>
      <Prop muted>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
          <path d="M2 4.5 7 2l5 2.5v5L7 12 2 9.5v-5Z" />
        </svg>
        Add to project
      </Prop>
    </aside>
  );
}
