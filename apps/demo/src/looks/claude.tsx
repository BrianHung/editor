import { type ReactNode, useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFClock } from "sf-symbols-lib/monochrome/SFClock";
import { SFDocumentOnDocument } from "sf-symbols-lib/monochrome/SFDocumentOnDocument";
import { SFFolder } from "sf-symbols-lib/monochrome/SFFolder";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFHandThumbsdown } from "sf-symbols-lib/monochrome/SFHandThumbsdown";
import { SFHandThumbsup } from "sf-symbols-lib/monochrome/SFHandThumbsup";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFBooksVertical } from "sf-symbols-lib/monochrome/SFBooksVertical";
import { SFPuzzlepiece } from "sf-symbols-lib/monochrome/SFPuzzlepiece";
import { SFCameraViewfinder } from "sf-symbols-lib/monochrome/SFCameraViewfinder";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { SFSidebarLeft } from "sf-symbols-lib/monochrome/SFSidebarLeft";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/components/ui/editor-menu";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import { type LookComposerProps, ld, SceneFrame } from "./kit";
import { people } from "./people";

// Measured on claude.ai (Dec 2026), light and dark.
const TEXT = ld("rgb(0 0 0 / 0.9)", "rgb(255 255 255 / 0.93)");
const SECONDARY = ld("rgb(0 0 0 / 0.6)", "rgb(255 255 255 / 0.57)");
const MUTED = SECONDARY;
const BORDER = ld("rgb(0 0 0 / 0.12)", "rgb(255 255 255 / 0.12)");
const HOVER = "hover:bg-[light-dark(rgb(0_0_0/0.075),rgb(255_255_255/0.075))]";
const ACCENT = "#d97757";
/** Claude sets its greeting and replies in Anthropic Serif; Source Serif 4, from Google Fonts, stands in. */
const SERIF = "'Source Serif 4', ui-serif, Georgia, 'Times New Roman', serif";

/** Claude's mark: a twelve-point spark. */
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

type Message = { id: number; role: "user" | "assistant"; content: ReactNode };

const CONVERSATION: Message[] = [
  { id: 1, role: "user", content: "Can you turn my launch notes into a short checklist?" },
  {
    id: 2,
    role: "assistant",
    content: (
      <>
        <p>Here's a checklist from your notes, in the order they need to happen:</p>
        <ol className="list-decimal pl-6 [&>li]:mt-1.5 [&>li]:pl-1">
          <li>Write the one-pager and share it for review</li>
          <li>Freeze the gallery on Thursday</li>
          <li>Ship once the error rate stays under 0.1% for a day</li>
        </ol>
        <p>Want me to add owners and dates to each step?</p>
      </>
    ),
  },
];

const ICON = `inline-flex size-7 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#2c84db] ${HOVER}`;

/** Claude's message box: a `+` menu of what to add, dictation, and the send button. */
export function ClaudeComposer({ placeholder = "How can I help you today?", onSend, children }: LookComposerProps) {
  return (
    <MessageComposer
      placeholder={placeholder}
      onSend={onSend}
      className="min-h-[103px] w-full"
      sendIcon={<SFArrowUp size={14} />}
      actions={
        <span className="flex w-full items-center gap-1" style={{ color: TEXT }}>
          <EditorMenu>
            <EditorMenuTrigger
              aria-label="Add files, connectors, and more"
              className={`${ICON} data-popup-open:bg-[light-dark(rgb(0_0_0/0.075),rgb(255_255_255/0.075))]`}
            >
              <SFPlus size={14} />
            </EditorMenuTrigger>
            <EditorMenuContent className="w-[232px]">
              <EditorMenuItem icon={<SFPaperclip size={15} />} shortcut="⌘U">
                Upload or add files
              </EditorMenuItem>
              <EditorMenuItem icon={<SFCameraViewfinder size={15} />}>Take a screenshot</EditorMenuItem>
              <EditorMenuSeparator />
              <EditorSubmenu>
                <EditorSubmenuTrigger icon={<SFPuzzlepiece size={15} />}>Connectors</EditorSubmenuTrigger>
                <EditorMenuContent side="right" align="start" sideOffset={8} className="w-[200px]">
                  <EditorMenuItem icon={<SFFolder size={15} />}>Drive</EditorMenuItem>
                  <EditorMenuItem icon={<SFBooksVertical size={15} />}>Docs</EditorMenuItem>
                </EditorMenuContent>
              </EditorSubmenu>
              <EditorMenuSeparator />
              <EditorMenuItem icon={<SFLightbulb size={15} />}>Research</EditorMenuItem>
              <EditorMenuItem icon={<SFGlobe size={15} />}>Web search</EditorMenuItem>
            </EditorMenuContent>
          </EditorMenu>
          <button type="button" aria-label="Dictate" className={`ml-auto ${ICON}`}>
            <SFMicrophone size={15} />
          </button>
        </span>
      }
    >
      {children}
    </MessageComposer>
  );
}

/** Claude in a look: the new-chat page with its greeting, or a conversation with the box docked below it. */
export function ClaudeScene({ view = "home" }: { view?: "home" | "chat" }) {
  const [messages, setMessages] = useState<Message[]>(view === "chat" ? CONVERSATION : []);
  const composer = (
    <div className="flex w-full flex-col gap-2">
      <ClaudeComposer
        placeholder={messages.length ? "Reply to Claude..." : "How can I help you today?"}
        onSend={(text) => setMessages((m) => [...m, { id: Date.now(), role: "user", content: text }])}
      >
        <MentionMenu people={people} />
      </ClaudeComposer>
      <div className="flex items-center px-1 text-[14px]" aria-hidden>
        <span className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 ${HOVER}`}>
          Project <SFChevronDown size={9} style={{ color: MUTED }} />
        </span>
        <span className={`ml-auto flex h-7 items-center gap-1.5 rounded-lg px-2.5 ${HOVER}`}>
          Opus 5.5 <span style={{ color: MUTED }}>High</span>
        </span>
        <span className={`flex h-7 items-center rounded-lg px-2.5 ${HOVER}`}>Auto</span>
      </div>
    </div>
  );
  return (
    <SceneFrame label="Claude" look="claude" className="flex-row" style={{ background: ld("#fff", "#191919"), borderColor: BORDER, color: TEXT }}>
      <Sidebar />
      {messages.length ? (
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-12 shrink-0 items-center gap-1.5 px-4 text-[14px]" aria-hidden>
            <span className="truncate" style={{ color: TEXT }}>
              Launch checklist
            </span>
            <SFChevronDown size={9} style={{ color: MUTED }} />
            <span className="ml-auto flex h-8 items-center rounded-lg border-[0.5px] px-3 text-[14px]" style={{ borderColor: BORDER }}>
              Share
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4">
            <div className="mx-auto flex max-w-[768px] flex-col gap-6 pt-4 pb-6">
              {messages.map((m) =>
                m.role === "user" ? (
                  <p
                    key={m.id}
                    className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-xl px-4 py-3 text-[15px] leading-[21px]"
                    style={{ background: ld("hsl(0 0% 4.3% / 0.05)", "hsl(0 0% 100% / 0.05)") }}
                  >
                    {m.content}
                  </p>
                ) : (
                  <div key={m.id}>
                    <div className="flex flex-col gap-3 text-[15px] leading-[21px]" style={{ fontFamily: SERIF, fontWeight: 360 }}>
                      {m.content}
                    </div>
                    <div className="-ml-1.5 mt-3 flex items-center gap-0.5" style={{ color: MUTED }} aria-hidden>
                      {[SFDocumentOnDocument, SFHandThumbsup, SFHandThumbsdown, SFArrowClockwise].map((Icon, i) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of icons
                        <span key={i} className="flex size-8 items-center justify-center rounded-md">
                          <Icon size={14} />
                        </span>
                      ))}
                    </div>
                    <span className="mt-2 block w-fit">
                      <Spark size={28} />
                    </span>
                  </div>
                ),
              )}
            </div>
          </div>
          <div className="mx-auto w-full max-w-[800px] shrink-0 px-4 pb-4">{composer}</div>
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center px-4 pb-16">
          <div className="flex w-full max-w-[672px] flex-col items-center gap-6">
            <h2 className="flex items-center gap-2.5 text-[29.92px] leading-[1.2]" style={{ color: TEXT, fontFamily: SERIF, fontWeight: 320 }}>
              <Spark size={30} />
              What shall we think through?
            </h2>
            {composer}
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

/** Claude's sidebar: 32px rows in 14px sans, sections in 12px muted. */
function Sidebar() {
  const row = `flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[14px] ${HOVER}`;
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
        <div key={label} className={row} style={i === 0 ? { background: ld("rgb(0 0 0 / 0.075)", "rgb(255 255 255 / 0.15)") } : undefined}>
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
