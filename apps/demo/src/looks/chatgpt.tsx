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
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFPhoto } from "sf-symbols-lib/monochrome/SFPhoto";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { SFSidebarLeft } from "sf-symbols-lib/monochrome/SFSidebarLeft";
import { SFSquareAndArrowUp } from "sf-symbols-lib/monochrome/SFSquareAndArrowUp";
import { SFSquareAndPencil } from "sf-symbols-lib/monochrome/SFSquareAndPencil";
import { EditorMenu, EditorMenuContent, EditorMenuItem, EditorMenuSeparator, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import { type LookComposerProps, ld, SceneFrame } from "./kit";
import { people } from "./people";

// Measured on chatgpt.com (Dec 2026).
const TEXT = ld("#0d0d0d", "#ededed");
const SECONDARY = ld("#5d5d5d", "#afafaf");
const HOVER = "hover:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";
const PAGE = ld("#fff", "#0e0e0e");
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

const ICON = `inline-flex size-9 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff] ${HOVER}`;

/** ChatGPT's message box: a `+` menu as wide as the box, the model, dictation, and send. */
export function ChatGPTComposer({ placeholder = "Ask anything", onSend, children }: LookComposerProps) {
  // The menu opens against the whole box, as wide as it, not against the `+`.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  return (
    <div ref={setBox} className="w-full">
      <MessageComposer
        placeholder={placeholder}
        onSend={onSend}
        className="min-h-[127px] w-full"
        sendIcon={<SFArrowUp size={16} />}
        actions={
          <span className="flex w-full items-center gap-1" style={{ color: SECONDARY }}>
            <EditorMenu>
              <EditorMenuTrigger
                aria-label="Add photos, files, and tools"
                className={`${ICON} data-popup-open:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]`}
              >
                <SFPlus size={18} />
              </EditorMenuTrigger>
              <EditorMenuContent anchor={box} side="top" sideOffset={8} className="w-(--anchor-width)">
                <EditorMenuItem icon={<SFPaperclip size={18} />} description="Upload from computer">
                  Add photos & files
                </EditorMenuItem>
                <EditorMenuSeparator />
                <EditorMenuItem icon={<SFPhoto size={18} />} description="Visualize anything">
                  Create image
                </EditorMenuItem>
                <EditorMenuItem icon={<SFLightbulb size={18} />} description="Think longer for better answers">
                  Thinking
                </EditorMenuItem>
                <EditorMenuItem icon={<SFMagnifyingglass size={18} />} description="Get a detailed report">
                  Deep research
                </EditorMenuItem>
                <EditorMenuItem icon={<SFGlobe size={18} />} description="Find real-time news and info">
                  Web search
                </EditorMenuItem>
              </EditorMenuContent>
            </EditorMenu>
            <span className="ml-auto px-2 text-[14px]" aria-hidden>
              <span style={{ color: TEXT }}>GPT</span> Auto
            </span>
            <button type="button" aria-label="Dictate" className={ICON}>
              <SFMicrophone size={16} />
            </button>
          </span>
        }
      >
        {children}
      </MessageComposer>
    </div>
  );
}

/** ChatGPT in a look: the new-chat page, or a conversation with the box docked below it. */
export function ChatGPTScene({ view = "home" }: { view?: "home" | "chat" }) {
  const [messages, setMessages] = useState<Message[]>(view === "chat" ? CONVERSATION : []);
  const composer = (
    <ChatGPTComposer onSend={(text) => setMessages((m) => [...m, { id: Date.now(), role: "user", content: text }])}>
      <MentionMenu people={people} />
    </ChatGPTComposer>
  );
  return (
    <SceneFrame label="ChatGPT" look="chatgpt" className="flex-row border-black/10 dark:border-white/10" style={{ background: PAGE, color: TEXT }}>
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
                      style={{ background: ld("#f4f4f4", "#212121") }}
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
            <h2 className="text-center text-[24px] leading-[28.8px]">What should we work on?</h2>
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
    <nav aria-hidden className="hidden shrink-0 @min-[880px]:flex">
      <div className="flex w-[52px] flex-col items-center gap-3 pt-3" style={{ background: ld("#f9f9f9", "#000"), color: SECONDARY }}>
        <SFSquareAndPencil size={16} />
        <SFMagnifyingglass size={16} />
        <SFBooksVertical size={16} />
      </div>
      <div className="flex w-[260px] flex-col px-1.5 pt-2" style={{ background: PAGE }}>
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
        <div className="mt-5 px-2.5 pb-1 font-medium text-[14px]" style={{ color: SECONDARY }}>
          Recents
        </div>
        {CHATS.map((c, i) => (
          <div key={c} className={row} style={i === active ? { background: ld("rgb(0 0 0 / 0.05)", "rgb(255 255 255 / 0.1)") } : undefined}>
            <span className="truncate">{c}</span>
          </div>
        ))}
      </div>
    </nav>
  );
}
