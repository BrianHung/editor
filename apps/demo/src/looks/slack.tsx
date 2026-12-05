import { useEffect, useRef, useState } from "react";
import { SFAt } from "sf-symbols-lib/monochrome/SFAt";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFChevronLeftForwardslashChevronRight } from "sf-symbols-lib/monochrome/SFChevronLeftForwardslashChevronRight";
import { SFFaceSmiling } from "sf-symbols-lib/monochrome/SFFaceSmiling";
import { SFLink } from "sf-symbols-lib/monochrome/SFLink";
import { SFListBullet } from "sf-symbols-lib/monochrome/SFListBullet";
import { SFListNumber } from "sf-symbols-lib/monochrome/SFListNumber";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPaperplaneFill } from "sf-symbols-lib/monochrome/SFPaperplaneFill";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFSquareAndPencil } from "sf-symbols-lib/monochrome/SFSquareAndPencil";
import { SFTextformat } from "sf-symbols-lib/monochrome/SFTextformat";
import { EmojiPickerButton } from "@/components/ui/emoji-picker";
import { FormattingToolbar, MarkButtons } from "@/components/ui/formatting-toolbar";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import { ld, SceneFrame } from "./kit";
import { people } from "./people";

type Message = { id: number; author: string; color: string; time: string; text: string };

const INITIAL: Message[] = [
  { id: 1, author: "Grace Hopper", color: "#2d9ee0", time: "9:58 AM", text: "standup in 2, who's taking notes?" },
  { id: 2, author: "Alan Turing", color: "#1264a3", time: "9:59 AM", text: "I can. Agenda's in the canvas." },
  {
    id: 3,
    author: "Ada Lovelace",
    color: "#e8912d",
    time: "10:02 AM",
    text: "Shipping the editor gallery today 🎉 Try ⌘B, a list, or an @mention in the box below.",
  },
];

const MUTED = ld("#616061", "#ababad");
const DIVIDER = ld("#dddddd", "#35373b");
const CHANNELS = ["announcements", "design", "general", "random"];

export function SlackScene() {
  const [messages, setMessages] = useState(INITIAL);
  const list = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolls to the newest message
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages.length]);
  return (
    <SceneFrame
      label="Slack"
      look="slack"
      className="flex-row border-[#dddddd] dark:border-[#35373b]"
      style={{ background: ld("#fff", "#1a1d21"), color: ld("#1d1c1d", "#d1d2d3"), fontFamily: "Lato, ui-sans-serif, system-ui, sans-serif" }}
    >
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[49px] shrink-0 items-center gap-2 px-4" style={{ borderBottom: `1px solid ${DIVIDER}` }}>
          <span className="font-black text-[18px] leading-6"># general</span>
          <span className="text-[13px]" style={{ color: MUTED }}>
            5 members
          </span>
        </div>
        <div ref={list} className="flex min-h-0 flex-1 flex-col overflow-y-auto py-2">
          <div className="mt-auto flex flex-col">
            {messages.map((m) => (
              <div key={m.id} className="flex gap-2 px-5 py-2 hover:bg-[light-dark(#f8f8f8,#222529)]">
                <span
                  className="flex size-9 flex-none items-center justify-center rounded-[8px] font-bold text-[15px] text-white"
                  style={{ background: m.color }}
                  aria-hidden
                >
                  {m.author[0]}
                </span>
                <div className="-mt-1 min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="font-black text-[15px] leading-[22px]">{m.author}</span>
                    <span className="text-[12px] leading-[17.6px]" style={{ color: MUTED }}>
                      {m.time}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-[15px] leading-[22px]">{m.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="shrink-0 px-5 pb-5">
          <MessageComposer
            placeholder="Message #general"
            onSend={(text) => setMessages((m) => [...m, { id: Date.now(), author: "Ada Lovelace", color: "#e8912d", time: "now", text }])}
            className="group/composer focus-within:shadow-[0_1px_3px_rgba(0,0,0,0.08)] [&>[data-slot=editor-content]]:min-h-[38px] [&>[data-slot=editor-content]]:py-2 [&>div:last-child]:h-10 [&>div:last-child]:pr-1.5 [&>div:last-child]:pl-1.5"
            header={<Formatting />}
            actions={<Actions />}
            sendIcon={<SFPaperplaneFill size={15} />}
          >
            <MentionMenu people={people} />
          </MessageComposer>
        </div>
      </div>
    </SceneFrame>
  );
}

const STATIC = "flex size-7 items-center justify-center rounded-[4px]";
const Divider = () => <span aria-hidden className="mx-1 h-5 w-px" style={{ background: DIVIDER }} />;

function Formatting() {
  return (
    <FormattingToolbar
      marks={["strong", "em", "strike"]}
      className="h-[38px] rounded-t-[8px] p-1 opacity-60 group-focus-within/composer:bg-[light-dark(#f8f8f8,transparent)] group-focus-within/composer:opacity-100"
    >
      <Divider />
      <span aria-hidden className={STATIC}>
        <SFLink size={15} />
      </span>
      <Divider />
      <span aria-hidden className={STATIC}>
        <SFListNumber size={15} />
      </span>
      <span aria-hidden className={STATIC}>
        <SFListBullet size={15} />
      </span>
      <Divider />
      <MarkButtons marks={["code"]} />
      <span aria-hidden className={STATIC}>
        <SFChevronLeftForwardslashChevronRight size={15} />
      </span>
    </FormattingToolbar>
  );
}

function Actions() {
  const icon = `${STATIC} hover:bg-[light-dark(rgb(29_28_29/0.06),rgb(232_232_232/0.06))]`;
  return (
    <span className="flex items-center gap-0.5" style={{ color: ld("#454447", "#b9babd") }}>
      <button type="button" aria-label="Attach" className={`${icon} rounded-full bg-[light-dark(rgb(29_28_29/0.06),rgb(232_232_232/0.06))]`}>
        <SFPlus size={13} />
      </button>
      <button type="button" aria-label="Show formatting" className={icon}>
        <SFTextformat size={16} />
      </button>
      <EmojiPickerButton aria-label="Emoji" className={icon}>
        <SFFaceSmiling size={16} />
      </EmojiPickerButton>
      <button type="button" aria-label="Mention someone" className={icon}>
        <SFAt size={16} />
      </button>
      <span aria-hidden className="mx-1 h-5 w-px" style={{ background: DIVIDER }} />
      <button type="button" aria-label="Record audio" className={icon}>
        <SFMicrophone size={15} />
      </button>
    </span>
  );
}

function Sidebar() {
  return (
    <nav
      aria-hidden
      className="hidden w-[260px] shrink-0 flex-col @min-[880px]:flex"
      style={{ background: ld("#3f0e40", "#19171d"), color: ld("rgb(255 255 255 / 0.7)", "#ababad") }}
    >
      <div className="flex h-[49px] items-center gap-1 px-4 font-black text-[18px] text-white" style={{ borderBottom: "1px solid rgb(255 255 255 / 0.1)" }}>
        Atlas
        <SFChevronDown size={10} />
        <span className="ml-auto flex size-8 items-center justify-center rounded-full bg-white text-[#3f0e40]">
          <SFSquareAndPencil size={14} />
        </span>
      </div>
      <div className="mt-3 flex h-7 items-center gap-1.5 px-4 text-[15px]">
        <SFChevronDown size={9} />
        Channels
      </div>
      {CHANNELS.map((c) => (
        <div
          key={c}
          className="mx-2 flex h-7 items-center gap-2 rounded-[6px] px-2.5 text-[15px]"
          style={c === "general" ? { background: "#1164a3", color: "#fff", fontWeight: 700 } : undefined}
        >
          <span className="w-3 text-center opacity-80">#</span>
          {c}
        </div>
      ))}
      <div className="mt-3 flex h-7 items-center gap-1.5 px-4 text-[15px]">
        <SFChevronDown size={9} />
        Direct messages
      </div>
      {people.slice(1, 4).map((p) => (
        <div key={p.id} className="mx-2 flex h-7 items-center gap-2 rounded-[6px] px-2.5 text-[15px]">
          <span className="flex size-5 items-center justify-center rounded-[4px] bg-[#e8912d] font-bold text-[11px] text-white">{p.name[0]}</span>
          {p.name}
        </div>
      ))}
    </nav>
  );
}
