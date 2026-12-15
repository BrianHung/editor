import { defineComposer, newLineOnEnter, sendOnModEnter } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { type ReactNode, useState } from "react";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { SFEllipsis } from "sf-symbols-lib/monochrome/SFEllipsis";
import { SFFaceSmiling } from "sf-symbols-lib/monochrome/SFFaceSmiling";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFStar } from "sf-symbols-lib/monochrome/SFStar";
import { EmojiPickerButton } from "@/components/ui/emoji-picker";
import { BlockHandle } from "@/components/ui/block-handle";
import { EmojiMenu } from "@/components/ui/emoji-menu";
import { CommentComposer } from "@/components/comment-composer";
import { defineMessage } from "@/components/message-composer";
import { definePage, PageEditor } from "@/components/page-editor";
import { Avatar, ld, SceneFrame } from "../kit";
import type { StyleComposerProps } from "../style";
import { palette } from "./palette";
import { LinearKeys, LinearToolbar } from "./blocks";
import { LinearMenus, linearMentions } from "./menus";

// The description's and the comment box's `/` and `@` menus are Linear's own (LinearMenus); `> ` makes a quote,
// Enter on two blank lines at a code block's end leaves it, and Backspace leaves a heading that opens the description one.
const page = union(
  definePage({ blockSelection: false, quoteTrigger: ">", codeBlock: { leaveOnTripleEnter: true }, blockKeys: { keepFirstHeading: true }, palette }),
  linearMentions,
);

const PLACEHOLDER = "Leave a comment…";

// Linear's comment keys: ⌘Enter sends, Enter (and Shift+Enter) starts a line.
const commentExtension = union(defineComposer(), linearMentions, sendOnModEnter(), newLineOnEnter(), defineMessage());

const C = {
  panel: ld("lch(97.94 0.5 282)", "lch(5.52 0.4 272)"),
  panelBorder: ld("lch(89.84 0 282)", "lch(13.08 1.48 272)"),
  title: ld("lch(9.794 0 282)", "lch(100 0 272)"),
  text: ld("lch(19.588 1.25 282)", "lch(90.451 1.2 272)"),
  muted: ld("lch(39.176 1.25 282)", "lch(61.803 1.2 272)"),
  card: ld("lch(100 0 282)", "lch(9.232 0.85 272)"),
  cardBorder: ld("lch(91.9 0 282)", "lch(16.793 1.93 272)"),
  divider: ld("lch(89.84 0 282)", "lch(18.48 1.48 272)"),
  status: ld("lch(64.64 1.25 282)", "lch(61.8 1.2 272)"),
  // A comment's text, author and time, measured in Linear: a step off the description's.
  comment: ld("lch(20 1 282)", "lch(90.826 1.425 272)"),
  author: ld("lch(10 0 282)", "lch(100 0 272)"),
  time: ld("lch(40 1 282)", "lch(63.304 1.425 272)"),
};
const FONT = "'Inter Variable', Inter, 'SF Pro Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const CARD_SHADOW = "shadow-[0_3px_6px_-2px_lch(0_0_0/0.02),0_1px_1px_lch(0_0_0/0.04)] dark:shadow-[0_0.5px_1px_1px_lch(0_0_0/0.3)]";
const BODY = "text-[15px] leading-6 font-[450] tracking-[-0.1px]";

const DESCRIPTION =
  "<p>The editor menus should open where the caret is, and keys go to the menu while it's open.</p><ul><li><p>Slash menu</p></li><li><p>Mentions, with <code>@</code></p></li></ul>";

type Comment = { id: number; author: string; color: string; time: string; text: string };

const COMMENTS: Comment[] = [
  {
    id: 1,
    author: "Grace Hopper",
    color: "#f97316",
    time: "2d ago",
    text: "Repro'd on Safari 18: the menu opened under the toolbar when the page was scrolled. Flipping it fixes it.",
  },
  { id: 2, author: "Alan Turing", color: "#22c55e", time: "1d ago", text: "Nice catch. Shipping the fix with the next release." },
];

export function LinearScene() {
  const [comments, setComments] = useState(COMMENTS);
  const send: StyleComposerProps["onSend"] = ({ text }) =>
    setComments((cs) => [...cs, { id: Date.now(), author: "Ada Lovelace", color: "#5e6ad2", time: "just now", text }]);
  return (
    <SceneFrame label="Linear" styleId="linear" style={{ background: C.panel, borderColor: C.panelBorder, color: C.text, fontFamily: FONT }}>
      <Breadcrumb />
      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-10 [scrollbar-width:none] @min-[640px]:px-[53.5px]">
          <div className="mx-auto max-w-[596px] pt-10 @min-[640px]:pt-[59.8px]">
            <h1 className="font-semibold text-[24px] leading-[38.4px] tracking-[-0.1px]" style={{ color: C.title }}>
              Menus open at the caret
            </h1>
            <div className={`mt-6 ${BODY}`}>
              <PageEditor.Root defaultContent={DESCRIPTION} extension={page}>
                <PageEditor.Content aria-label="Issue description" />
                <BlockHandle palette={palette} />
                <EmojiMenu />
                <LinearToolbar />
                <PageEditor.Controls mediaBreakout={false} />
                <LinearKeys />
                <LinearMenus />
                {/* Inside the editor, so a picked emoji goes into the description. */}
                <div className="mt-[26px] -ml-1.5 flex h-7 items-center gap-1">
                  <EmojiPickerButton aria-label="Add emoji" side="bottom" className="flex size-7 items-center justify-center rounded-full">
                    <SFFaceSmiling size={14} />
                  </EmojiPickerButton>
                  <span aria-hidden className="flex size-7 items-center justify-center rounded-full">
                    <SFPaperclip size={14} />
                  </span>
                </div>
              </PageEditor.Root>
            </div>
            <div className="mt-[27.7px] -ml-1.5 flex h-6 w-fit items-center gap-1.5 rounded-full pr-3 pl-1.5 font-medium text-[12px]" aria-hidden>
              <SFPlus size={11} /> Add sub-issues
            </div>
            <div className="mt-[14.3px] h-px" style={{ background: C.divider }} />
            <div className="mt-[22.3px] flex h-[23px] items-center">
              <h2 className="font-semibold text-[15px] leading-[23px]" style={{ color: C.title }}>
                Activity
              </h2>
              <div className="ml-auto flex items-center gap-1 font-medium text-[12px]" style={{ color: C.muted }} aria-hidden>
                <span className="flex h-8 items-center rounded-full px-3">Unsubscribe</span>
                <Avatar name="Ada Lovelace" size={20} color="#5e6ad2" fontSize={9} />
              </div>
            </div>
            <div className="mt-[23.7px] flex h-[16.8px] items-center gap-2 font-medium text-[12px] leading-[16.8px]" style={{ color: C.muted }}>
              <Avatar name="Katherine Johnson" size={16} color="#8b5cf6" fontSize={7} />
              <span>
                <span style={{ color: C.text }}>Katherine Johnson</span> created the issue · 3mo ago
              </span>
            </div>
            <div className="mt-4 flex flex-col gap-4">
              {comments.map((c) => (
                <article
                  key={c.id}
                  className={`rounded-[8px] px-4 py-3 @min-[640px]:-ml-2 @min-[640px]:w-[612px] ${CARD_SHADOW}`}
                  style={{ background: C.card, border: `0.5px solid ${C.cardBorder}` }}
                >
                  <header className="flex h-5 items-center gap-2">
                    <Avatar name={c.author} size={20} color={c.color} fontSize={9} />
                    <span className="font-medium text-[13px]" style={{ color: C.author }}>
                      {c.author}
                    </span>
                    <span className="font-[450] text-[13px]" style={{ color: C.time }}>
                      {c.time}
                    </span>
                  </header>
                  <p className={`mt-2 whitespace-pre-wrap ${BODY}`} style={{ color: C.comment }}>
                    {c.text}
                  </p>
                </article>
              ))}
            </div>
            <div className={`mt-4 @min-[640px]:-ml-2 @min-[640px]:w-[612px] ${BODY}`}>
              <Editor.Root extension={commentExtension}>
                <CommentComposer
                  placeholder={PLACEHOLDER}
                  onSend={send}
                  className="min-h-[83px]"
                  actions={
                    <span className="mr-2 flex size-6 items-center justify-center" style={{ color: C.text }} aria-hidden>
                      <SFPaperclip size={14} />
                    </span>
                  }
                >
                  <LinearKeys />
                  <LinearMenus />
                </CommentComposer>
              </Editor.Root>
            </div>
          </div>
        </div>
        <Properties />
      </div>
    </SceneFrame>
  );
}

function Breadcrumb() {
  return (
    <div
      className="flex h-11 shrink-0 items-center gap-2 pr-3 pl-[21px] font-medium text-[13px] leading-4"
      style={{ borderBottom: `0.5px solid ${C.divider}` }}
      aria-hidden
    >
      {/* Narrow, the team and view go and the identifier stays whole: only the title truncates. */}
      <span className="flex shrink-0 items-center gap-2 whitespace-nowrap @max-[480px]:hidden">
        <span className="flex size-[18px] items-center justify-center rounded-[5px] bg-[#d97706] font-semibold text-[10px] text-white">A</span>
        <span>Atlas</span>
        <SFChevronRight size={9} style={{ color: C.muted }} />
        <span>Issues</span>
        <SFChevronRight size={9} style={{ color: C.muted }} />
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="shrink-0 whitespace-nowrap" style={{ color: C.muted }}>
          ENG-482
        </span>
        <span className="truncate">Menus open at the caret</span>
      </span>
      <span className="ml-1 shrink-0" style={{ color: C.muted }}>
        <SFStar size={13} />
      </span>
      <span className="shrink-0" style={{ color: C.muted }}>
        <SFEllipsis size={13} />
      </span>
    </div>
  );
}

function Prop({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return (
    <div className="flex h-8 items-center">
      <span className="-ml-1.5 flex h-7 items-center gap-1.5 rounded-full pr-2.5 pl-1.5 font-medium text-[13px]" style={muted ? { color: C.muted } : undefined}>
        {children}
      </span>
    </div>
  );
}

function Properties() {
  return (
    <aside aria-hidden className="hidden w-[281.5px] shrink-0 pt-4 pr-4 pl-4 @min-[900px]:block" style={{ borderLeft: `0.5px solid ${C.divider}` }}>
      <div className="mb-1 flex h-8 items-center font-medium text-[13px]" style={{ color: C.muted }}>
        Properties
      </div>
      <Prop>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
          <circle cx="7" cy="7" r="6" style={{ stroke: C.status }} strokeWidth="1.5" />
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
      <div className="mt-5 mb-1 flex h-8 items-center font-medium text-[13px]" style={{ color: C.muted }}>
        Labels
      </div>
      <div className="-mx-2 flex h-8 items-center gap-2.5 rounded-[6px] px-2 font-medium text-[13px]">
        <span className="flex h-6 items-center gap-1.5 rounded-full border-[0.5px] px-2 text-[12px]" style={{ borderColor: C.cardBorder }}>
          <span className="size-2 rounded-full bg-[#eb5757]" />
          Bug
        </span>
        <span style={{ color: C.muted }}>
          <SFPlus size={11} />
        </span>
      </div>
      <div className="mt-5 mb-1 flex h-8 items-center font-medium text-[13px]" style={{ color: C.muted }}>
        Project
      </div>
      <Prop muted>
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
          <path d="M2 4.5 7 2l5 2.5v5L7 12 2 9.5v-5Z" />
        </svg>
        Add to project
      </Prop>
    </aside>
  );
}
