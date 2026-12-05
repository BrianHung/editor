import { type ReactNode, useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFBubbleLeftAndBubbleRight } from "sf-symbols-lib/monochrome/SFBubbleLeftAndBubbleRight";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFChevronLeftForwardslashChevronRight } from "sf-symbols-lib/monochrome/SFChevronLeftForwardslashChevronRight";
import { SFClock } from "sf-symbols-lib/monochrome/SFClock";
import { SFCupAndSaucer } from "sf-symbols-lib/monochrome/SFCupAndSaucer";
import { SFDocumentOnDocument } from "sf-symbols-lib/monochrome/SFDocumentOnDocument";
import { SFFolder } from "sf-symbols-lib/monochrome/SFFolder";
import { SFGraduationcapFill } from "sf-symbols-lib/monochrome/SFGraduationcapFill";
import { SFHandThumbsdown } from "sf-symbols-lib/monochrome/SFHandThumbsdown";
import { SFHandThumbsup } from "sf-symbols-lib/monochrome/SFHandThumbsup";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFPencilLine } from "sf-symbols-lib/monochrome/SFPencilLine";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFSidebarLeft } from "sf-symbols-lib/monochrome/SFSidebarLeft";
import { SFSliderHorizontal3 } from "sf-symbols-lib/monochrome/SFSliderHorizontal3";
import { MessageComposer } from "@/components/ui/message-composer";
import { greeting, ld, SceneFrame } from "./kit";

const TEXT = ld("#141413", "#faf9f5");
const SECONDARY = ld("#3d3d3a", "#c2c0b6");
const MUTED = ld("#73726c", "#9c9a92");
const BORDER = ld("rgb(31 30 29 / 0.15)", "rgb(222 220 209 / 0.15)");
const ACCENT = "#d97757";
/** Claude sets its greeting and replies in a serif; Faustina, from Google Fonts, is the closest open one. */
const SERIF = "Faustina, ui-serif, Georgia, 'Times New Roman', serif";

const CHIPS = [
  { label: "Write", icon: SFPencilLine },
  { label: "Learn", icon: SFGraduationcapFill },
  { label: "Code", icon: SFChevronLeftForwardslashChevronRight },
  { label: "Life stuff", icon: SFCupAndSaucer },
  { label: "Claude's choice", icon: SFLightbulb },
];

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

/** Claude in a look: the new-chat page with its greeting, or a conversation with the box docked below it. */
export function ClaudeScene({ view = "home" }: { view?: "home" | "chat" }) {
  const [messages, setMessages] = useState<Message[]>(view === "chat" ? CONVERSATION : []);
  const icon = "inline-flex size-8 items-center justify-center rounded-lg border-[0.5px] hover:bg-[light-dark(#f5f4ed,#262624)]";
  const composer = (
    <MessageComposer
      placeholder={messages.length ? "Reply to Claude..." : "How can I help you today?"}
      onSend={(text) => setMessages((m) => [...m, { id: Date.now(), role: "user", content: text }])}
      className="w-full border-[0.5px]"
      sendIcon={<SFArrowUp size={14} />}
      actions={
        <span className="flex w-full items-center gap-2" style={{ color: MUTED }}>
          <button type="button" aria-label="Add files" className={icon} style={{ borderColor: BORDER }}>
            <SFPlus size={13} />
          </button>
          <button type="button" aria-label="Search and tools" className={icon} style={{ borderColor: BORDER }}>
            <SFSliderHorizontal3 size={14} />
          </button>
          <button type="button" aria-label="Extended thinking" className={icon} style={{ borderColor: BORDER }}>
            <SFClock size={14} />
          </button>
          <span className="ml-auto flex h-8 items-center gap-1 rounded-md px-2 text-[14px]" style={{ color: SECONDARY }}>
            Opus 4.5 <SFChevronDown size={9} />
          </span>
        </span>
      }
    />
  );
  return (
    <SceneFrame label="Claude" look="claude" className="flex-row" style={{ background: ld("#faf9f5", "#262624"), borderColor: BORDER, color: TEXT }}>
      <Rail />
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
                    className="ml-auto max-w-[75%] whitespace-pre-wrap rounded-xl px-4 py-2.5 text-[16px] leading-[1.5]"
                    style={{ background: ld("#f0eee6", "#141413") }}
                  >
                    {m.content}
                  </p>
                ) : (
                  <div key={m.id}>
                    <div className="flex flex-col gap-3 text-[16.5px] leading-[1.65]" style={{ fontFamily: SERIF }}>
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
          <div className="flex w-full max-w-[672px] flex-col items-center gap-8">
            <h2 className="flex items-center gap-3 font-light text-[2.5rem] leading-[1.2] tracking-[-0.01em]" style={{ color: SECONDARY, fontFamily: SERIF }}>
              <Spark size={32} />
              {greeting()}, Ada
            </h2>
            {composer}
            <div className="hidden flex-wrap justify-center gap-2 @min-[560px]:flex" aria-hidden>
              {CHIPS.map(({ label, icon: Icon }) => (
                <span
                  key={label}
                  className="flex h-8 items-center gap-1.5 rounded-lg border-[0.5px] px-2.5 text-[14px]"
                  style={{ borderColor: BORDER, color: SECONDARY }}
                >
                  <Icon size={13} style={{ color: MUTED }} />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </SceneFrame>
  );
}

function Rail() {
  const item = "flex size-8 items-center justify-center rounded-lg";
  return (
    <nav
      aria-hidden
      className="hidden w-14 shrink-0 flex-col items-center gap-2 py-2.5 @min-[640px]:flex"
      style={{ borderRight: `0.5px solid ${BORDER}`, color: MUTED }}
    >
      <span className={item}>
        <SFSidebarLeft size={16} />
      </span>
      <span className="flex size-8 items-center justify-center rounded-full text-white" style={{ background: ACCENT }}>
        <SFPlus size={12} />
      </span>
      <span className={item}>
        <SFBubbleLeftAndBubbleRight size={16} />
      </span>
      <span className={item}>
        <SFFolder size={15} />
      </span>
      <span
        className="mt-auto flex size-8 items-center justify-center rounded-full font-bold text-[12px]"
        style={{ background: ld("#3d3d3a", "#c2c0b6"), color: ld("#fff", "#141413") }}
      >
        AL
      </span>
    </nav>
  );
}
