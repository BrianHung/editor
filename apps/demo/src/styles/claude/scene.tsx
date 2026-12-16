import { Priority, union, withPriority } from "@editor-components/core";
import { defaultMentionKinds } from "@editor-components/mentions";
import { defineNodeComponents } from "@editor-components/react";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFClock } from "sf-symbols-lib/monochrome/SFClock";
import { SFDocumentOnDocument } from "sf-symbols-lib/monochrome/SFDocumentOnDocument";
import { SFFolder } from "sf-symbols-lib/monochrome/SFFolder";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFHandThumbsdown } from "sf-symbols-lib/monochrome/SFHandThumbsdown";
import { SFHandThumbsup } from "sf-symbols-lib/monochrome/SFHandThumbsup";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFSidebarLeft } from "sf-symbols-lib/monochrome/SFSidebarLeft";
import { SFSpeakerWave2 } from "sf-symbols-lib/monochrome/SFSpeakerWave2";
import { SFSquareAndArrowUp } from "sf-symbols-lib/monochrome/SFSquareAndArrowUp";
import { type ChatTurn, ChatThread, type SentFilesLook, useSimulatedChat } from "@/components/chat-thread";
import { defineMessageView } from "@/components/message";
import { ClaudeComposer } from "@/registry/blocks/claude-composer/claude-composer";
import { ClaudeMention } from "@/registry/blocks/claude-composer/claude-menus";
import { HOVER, MUTED, TEXT } from "@/registry/blocks/claude-composer/claude-ui";
import { ld, SceneFrame } from "../kit";

function Spark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden fill={ACCENT}>
      {Array.from({ length: 12 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed set of rays
        <rect key={i} x="11" y="1.5" width="2" height="10.5" rx="1" transform={`rotate(${i * 30 + (i % 2) * 6} 12 12)`} />
      ))}
    </svg>
  );
}

/** Messages as the box writes them: its lists, code and chips; a reply's Markdown, and code blocks with Copy. */
const VIEW = union(
  withPriority(defineNodeComponents({ mention: ClaudeMention }), Priority.high),
  defineMessageView({ mentions: { kinds: { ...defaultMentionKinds, skill: { prefix: "/" } } }, blocks: ["list", "code"] }),
);

const CONVERSATION: ChatTurn[] = [
  { id: 1, role: "user", markdown: "Can you turn my launch notes into a short checklist?" },
  {
    id: 2,
    role: "assistant",
    markdown: [
      "Here's a checklist from your notes, in the order they need to happen:",
      "",
      "1. Write the one-pager and share it for review",
      "2. Freeze the gallery on Thursday",
      "3. Ship once the error rate stays under 0.1% for a day",
      "",
      "Want me to add owners and dates to each step?",
    ].join("\n"),
  },
];

/** What Claude says to anything sent here. */
const REPLY = [
  "Happy to help. Here's how I'd start:",
  "",
  "1. Say what you want to end up with",
  "2. Share what you have so far",
  "",
  "Then I can draft the first version.",
].join("\n");

/** Claude's accent, its mark's orange. */
const ACCENT = "#d97757";
/** The sidebar's divider, measured in Claude: 10% in light and dark. */
const BORDER = ld("rgb(0 0 0 / 0.1)", "rgb(255 255 255 / 0.1)");
/** Claude sets its greeting and replies in Anthropic Serif; Literata, from Google Fonts, stands in: the closest measured match in x-height, width and stroke. */
const SERIF = "Literata, ui-serif, Georgia, 'Times New Roman', serif";

/** A file sent with a message: a card of its name, and "Pasted" or "File" under it. */
const FILES: SentFilesLook = {
  className: "flex w-56 items-center rounded-xl border border-black/10 px-3.5 py-2.5 dark:border-white/10",
  kind: (file) => (file.pasted ? "Pasted" : "File"),
};

/** Under a reply once it has ended: copy, read aloud, the thumbs and retry. */
const ACTIONS = [SFDocumentOnDocument, SFSpeakerWave2, SFHandThumbsup, SFHandThumbsdown, SFArrowClockwise];

/** As Claude's: the actions once the reply has ended, and the mark under the last reply alone. */
const replyFooter = (m: ChatTurn, last: boolean) => (
  <>
    {!m.streaming && (
      <div data-slot="reply-actions" className="-ml-1.5 mt-2 flex items-center" style={{ color: MUTED }} aria-hidden>
        {ACTIONS.map((Icon, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of icons
          <span key={i} className={`flex size-6 items-center justify-center rounded-[6px] ${HOVER}`}>
            <Icon size={14} />
          </span>
        ))}
      </div>
    )}
    {last && (
      <span data-slot="reply-mark" className="mt-2 block w-fit">
        <Spark size={28} />
      </span>
    )}
  </>
);

/** The claude-composer block in Claude's window: a new chat, or a conversation with a stand-in model. */
export function ClaudeScene({ view = "home" }: { view?: "home" | "chat" | undefined }) {
  const { messages, send, stop, streaming } = useSimulatedChat(view === "chat" ? CONVERSATION : [], REPLY);
  return (
    <SceneFrame label="Claude" styleId="claude" className="flex-row" style={{ background: ld("#fff", "#191919"), borderColor: BORDER, color: TEXT }}>
      <Sidebar />
      {messages.length ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-12 shrink-0 items-center gap-1.5 px-4 text-[14px]" aria-hidden>
            <span className="truncate" style={{ color: TEXT }}>
              Launch checklist
            </span>
            <SFChevronDown size={9} style={{ color: MUTED }} />
            <span className="ml-auto flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-[14px]">
              <SFSquareAndArrowUp size={14} />
              Share
            </span>
          </div>
          <ChatThread messages={messages} extension={VIEW} files={FILES} replyFooter={replyFooter} />
          <div className="mx-auto w-full max-w-[800px] shrink-0 px-4 pb-4">
            <ClaudeComposer docked placeholder="Reply" onSend={send} streaming={streaming} onStop={stop} />
          </div>
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center px-4 pb-16">
          <div className="flex w-full max-w-[656px] flex-col items-center gap-6">
            <h2 className="flex items-center gap-2.5 text-[32px] leading-[1.2] tracking-[-0.013em]" style={{ color: TEXT, fontFamily: SERIF, fontWeight: 360 }}>
              <Spark size={30} />
              What can I help you with?
            </h2>
            <ClaudeComposer placeholder="How can I help you today?" onSend={send} streaming={streaming} onStop={stop} />
          </div>
        </div>
      )}
    </SceneFrame>
  );
}

const NAV = [
  { label: "New", icon: SFPlus },
  { label: "Search", icon: SFMagnifyingglass },
  { label: "Projects", icon: SFFolder },
  { label: "Artifacts", icon: SFDocumentOnDocument },
  { label: "Scheduled", icon: SFClock },
];
const RECENTS = ["Launch checklist", "Soup for recovering from a cold", "Trip plan for Lisbon", "Rename a git branch"];

function Sidebar() {
  const row = `flex h-8 items-center gap-2.5 rounded-[8px] px-2.5 text-[14px] ${HOVER}`;
  return (
    <nav
      aria-hidden
      className="hidden w-[260px] shrink-0 flex-col gap-px px-2 py-2 @min-[760px]:flex"
      style={{ background: ld("#fafafa", "#1f1f1f"), borderRight: `0.5px solid ${BORDER}` }}
    >
      <div className="flex h-10 items-center gap-2 px-2.5 text-[18px]" style={{ fontFamily: SERIF, fontWeight: 500 }}>
        <SFSidebarLeft size={15} style={{ color: MUTED }} />
        Claude
      </div>
      {NAV.map(({ label, icon: Icon }, i) => (
        <div key={label} className={row} style={i === 0 ? { background: ld("rgb(0 0 0 / 0.1)", "rgb(255 255 255 / 0.15)") } : undefined}>
          <Icon size={14} />
          {label}
        </div>
      ))}
      <div className="mt-5 px-2.5 pb-1 text-[12px]" style={{ color: MUTED, fontWeight: 480 }}>
        Recents
      </div>
      {RECENTS.map((r) => (
        <div key={r} className={row}>
          <span className="truncate">{r}</span>
        </div>
      ))}
    </nav>
  );
}
