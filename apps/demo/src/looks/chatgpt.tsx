import { type ReactNode, useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFBooksVertical } from "sf-symbols-lib/monochrome/SFBooksVertical";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFDocumentOnDocument } from "sf-symbols-lib/monochrome/SFDocumentOnDocument";
import { SFHandThumbsdown } from "sf-symbols-lib/monochrome/SFHandThumbsdown";
import { SFHandThumbsup } from "sf-symbols-lib/monochrome/SFHandThumbsup";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFSpeakerWave2 } from "sf-symbols-lib/monochrome/SFSpeakerWave2";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFSidebarLeft } from "sf-symbols-lib/monochrome/SFSidebarLeft";
import { SFSquareAndArrowUp } from "sf-symbols-lib/monochrome/SFSquareAndArrowUp";
import { SFSquareAndPencil } from "sf-symbols-lib/monochrome/SFSquareAndPencil";
import { SFWaveform } from "sf-symbols-lib/monochrome/SFWaveform";
import { MessageComposer } from "@/components/ui/message-composer";
import { ld, SceneFrame } from "./kit";

const TEXT = ld("#0d0d0d", "#fff");
const SECONDARY = ld("#5d5d5d", "#afafaf");
const HOVER = "hover:bg-[light-dark(#f3f3f3,#424242)]";
const CHATS = ["Trip ideas for Lisbon", "Explain CRDTs simply", "Rename a git branch", "Sourdough schedule"];

type Message = { id: number; role: "user" | "assistant"; content: ReactNode };

const CONVERSATION: Message[] = [
  { id: 1, role: "user", content: "How do I rename a git branch?" },
  {
    id: 2,
    role: "assistant",
    content: (
      <>
        <p>
          Rename the branch you're on with <code className="rounded-[0.25rem] px-1 py-0.5 text-[14px]">git branch -m new-name</code>. If it's already on the
          remote, push the new name and delete the old one:
        </p>
        <ol className="list-decimal pl-6 [&>li]:mt-1 [&>li]:pl-1">
          <li>
            <code className="rounded-[0.25rem] px-1 py-0.5 text-[14px]">git push origin -u new-name</code>
          </li>
          <li>
            <code className="rounded-[0.25rem] px-1 py-0.5 text-[14px]">git push origin --delete old-name</code>
          </li>
        </ol>
      </>
    ),
  },
];

/** ChatGPT in a look: the new-chat page, or a conversation with the box docked below it. */
export function ChatGPTScene({ view = "home" }: { view?: "home" | "chat" }) {
  const [messages, setMessages] = useState<Message[]>(view === "chat" ? CONVERSATION : []);
  const icon = `inline-flex size-9 items-center justify-center rounded-full ${HOVER}`;
  const composer = (
    <MessageComposer
      placeholder="Ask anything"
      onSend={(text) => setMessages((m) => [...m, { id: Date.now(), role: "user", content: text }])}
      // One row, as ChatGPT's box is until the text wraps: + | text | mic | send.
      className="w-full flex-row items-end [&>[data-slot=editor-content]]:min-w-0 [&>[data-slot=editor-content]]:flex-1 [&>[data-slot=editor-content]]:py-1.5 [&>div:last-child]:contents [&>div:last-child>div]:contents [&_button[aria-label=Send]:disabled]:bg-editor-send-background [&_button[aria-label=Send]:disabled]:text-editor-send-foreground"
      // Empty, the button is voice mode; with text, it sends.
      sendIcon={
        <>
          <SFArrowUp size={16} className="[button:disabled_&]:hidden" />
          <SFWaveform size={17} className="hidden [button:disabled_&]:block" />
        </>
      }
      actions={
        <>
          <button type="button" aria-label="Add photos and files" className={`order-first ${icon}`}>
            <SFPlus size={16} />
          </button>
          <button type="button" aria-label="Dictate" className={`ml-auto ${icon}`}>
            <SFMicrophone size={16} />
          </button>
        </>
      }
    />
  );
  return (
    <SceneFrame
      label="ChatGPT"
      look="chatgpt"
      className="flex-row border-black/10 dark:border-white/10"
      style={{ background: ld("#fff", "#212121"), color: TEXT }}
    >
      <Sidebar active={view === "chat" ? 2 : -1} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[52px] shrink-0 items-center gap-1 px-2">
          <span className={`flex h-9 items-center gap-1 rounded-lg px-2.5 text-[18px] ${HOVER}`}>
            ChatGPT <SFChevronDown size={10} style={{ color: SECONDARY }} />
          </span>
          {messages.length ? (
            <span className={`ml-auto flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] ${HOVER}`} aria-hidden>
              <SFSquareAndArrowUp size={14} /> Share
            </span>
          ) : null}
          <span
            className={`flex size-8 items-center justify-center rounded-full bg-[#6e56cf] font-medium text-[12px] text-white ${messages.length ? "" : "ml-auto"}`}
            aria-hidden
          >
            AL
          </span>
        </div>
        {messages.length ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto px-4">
              <div className="mx-auto flex max-w-[768px] flex-col gap-6 pt-4 pb-6">
                {messages.map((m) =>
                  m.role === "user" ? (
                    <p
                      key={m.id}
                      className="ml-auto max-w-[70%] whitespace-pre-wrap rounded-[18px] px-4 py-1.5 text-[16px] leading-6"
                      style={{ background: ld("#f4f4f4", "#303030") }}
                    >
                      {m.content}
                    </p>
                  ) : (
                    <div key={m.id}>
                      <div className="flex flex-col gap-3 text-[16px] leading-7 [&_code]:bg-[light-dark(#ececec,#424242)]">{m.content}</div>
                      <div className="-ml-2 mt-2 flex items-center" style={{ color: SECONDARY }} aria-hidden>
                        {[SFDocumentOnDocument, SFHandThumbsup, SFHandThumbsdown, SFSpeakerWave2, SFArrowClockwise].map((Icon, i) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of icons
                          <span key={i} className="flex size-8 items-center justify-center rounded-lg">
                            <Icon size={15} />
                          </span>
                        ))}
                      </div>
                    </div>
                  ),
                )}
              </div>
            </div>
            <div className="mx-auto w-full max-w-[800px] shrink-0 px-4 pb-2">
              {composer}
              <p className="py-2 text-center text-[12px]" style={{ color: SECONDARY }}>
                ChatGPT can make mistakes. Check important info.
              </p>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-7 px-4 pb-20">
            <h2 className="text-center text-[28px] leading-[34px]">What can I help with?</h2>
            <div className="w-full max-w-[768px]">{composer}</div>
          </div>
        )}
      </div>
    </SceneFrame>
  );
}

function Sidebar({ active }: { active: number }) {
  const row = "flex h-9 items-center gap-2 rounded-[10px] px-2.5 text-[14px]";
  return (
    <nav aria-hidden className="hidden w-[260px] shrink-0 flex-col px-1.5 pt-2 @min-[880px]:flex" style={{ background: ld("#f9f9f9", "#181818") }}>
      <div className="mb-2 flex h-9 items-center px-2.5">
        <SFSidebarLeft size={18} />
      </div>
      <div className={row}>
        <SFSquareAndPencil size={15} /> New chat
      </div>
      <div className={row}>
        <SFMagnifyingglass size={15} /> Search chats
      </div>
      <div className={row}>
        <SFBooksVertical size={15} /> Library
      </div>
      <div className="mt-5 px-2.5 pb-1 text-[14px]" style={{ color: SECONDARY }}>
        Chats
      </div>
      {CHATS.map((c, i) => (
        <div key={c} className={row} style={i === active ? { background: ld("#ececec", "#2a2a2a") } : undefined}>
          <span className="truncate">{c}</span>
        </div>
      ))}
    </nav>
  );
}
