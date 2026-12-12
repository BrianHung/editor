import { Priority, union, withPriority } from "@editor-components/core";
import { defaultMentionKinds } from "@editor-components/mentions";
import { defineNodeComponents } from "@editor-components/react";
import type { Node } from "prosemirror-model";
import { useEffect, useRef, useState } from "react";
import { SFBooksVertical } from "sf-symbols-lib/monochrome/SFBooksVertical";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFDocumentOnDocument } from "sf-symbols-lib/monochrome/SFDocumentOnDocument";
import { SFHandThumbsdown } from "sf-symbols-lib/monochrome/SFHandThumbsdown";
import { SFHandThumbsup } from "sf-symbols-lib/monochrome/SFHandThumbsup";
import { SFArrowClockwise } from "sf-symbols-lib/monochrome/SFArrowClockwise";
import { SFSpeakerWave2 } from "sf-symbols-lib/monochrome/SFSpeakerWave2";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFSidebarLeft } from "sf-symbols-lib/monochrome/SFSidebarLeft";
import { SFSquareAndArrowUp } from "sf-symbols-lib/monochrome/SFSquareAndArrowUp";
import { SFSquareAndPencil } from "sf-symbols-lib/monochrome/SFSquareAndPencil";
import { ld, SceneFrame } from "../kit";
import { TEXT, SECONDARY, HOVER, PAGE } from "./colors";
import { Message, defineMessageView } from "@/components/message";
import { ChatGPTComposer } from "./composer";
import { ChatGPTMention } from "./menus";

const CHATS = ["Trip ideas for Lisbon", "Explain CRDTs simply", "Rename a git branch", "Sourdough schedule"];

/** A message: your own as the box's document, or Markdown, as a reply comes; `streaming` while more of it is coming. */
type Turn = { id: number; role: "user" | "assistant"; doc?: Node; markdown?: string; streaming?: boolean };

/** Messages as the box writes them: its blocks and mentions, an app as its chip; replies' Markdown and code blocks with Copy. */
const VIEW = union(
  withPriority(defineNodeComponents({ mention: ChatGPTMention }), Priority.high),
  defineMessageView({ mentions: { selectable: false, kinds: { ...defaultMentionKinds, app: { prefix: "" } } }, blocks: ["list", "code"] }),
);

const CONVERSATION: Turn[] = [
  { id: 1, role: "user", markdown: "How do I rename a git branch?" },
  {
    id: 2,
    role: "assistant",
    markdown: [
      "Rename the branch you're on with `git branch -m new-name`. If it's already on the remote, push the new name and delete the old one:",
      "",
      "1. `git push origin -u new-name`",
      "2. `git push origin --delete old-name`",
    ].join("\n"),
  },
];

/** The reply to anything you send: Markdown a model might write, streamed in a few characters at a time. */
const REPLY = [
  "Here's the short version. Rename the branch locally, then **push the new name** and remove the old one:",
  "",
  "```sh",
  "git branch -m old-name new-name",
  "git push origin -u new-name",
  "git push origin --delete old-name",
  "```",
  "",
  "A few things to check afterwards:",
  "",
  "- Anyone else with the branch runs `git fetch --prune` to drop the old name",
  "- Open pull requests follow the rename on most hosts, but *check yours*",
  "",
  "Want the same steps for a branch you've already merged?",
].join("\n");

/** How many characters each tick of the stream adds: a model's tokens, a few characters each. */
const TOKENS = [3, 5, 2, 4, 6, 3];

export function ChatGPTScene({ view = "home" }: { view?: "home" | "chat" }) {
  const [messages, setMessages] = useState<Turn[]>(view === "chat" ? CONVERSATION : []);
  // The reply streaming in, a tick at a time: finished at once if you send again, stopped if the scene goes.
  const streaming = useRef<{ id: number; timer: ReturnType<typeof setInterval> } | null>(null);
  useEffect(() => () => clearInterval(streaming.current?.timer), []);
  const write = (id: number, at: number) =>
    setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, markdown: REPLY.slice(0, at), streaming: at < REPLY.length } : m)));
  const reply = (id: number) => {
    const last = streaming.current;
    if (last) {
      clearInterval(last.timer);
      write(last.id, REPLY.length);
    }
    let at = 0;
    let tick = 0;
    const timer = setInterval(() => {
      at = Math.min(REPLY.length, at + (TOKENS[tick++ % TOKENS.length] ?? 4));
      write(id, at);
      if (at < REPLY.length) return;
      clearInterval(timer);
      streaming.current = null;
    }, 30);
    streaming.current = { id, timer };
  };
  // The newest message in view, as the reply grows.
  const list = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolls as the messages change
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages]);
  const composer = (
    <ChatGPTComposer
      menuSide={messages.length ? "top" : "bottom"}
      onSend={({ doc }) => {
        const id = Date.now();
        setMessages((m) => [...m, { id, role: "user", doc }, { id: id + 1, role: "assistant", markdown: "", streaming: true }]);
        reply(id + 1);
      }}
    />
  );
  return (
    <SceneFrame label="ChatGPT" styleId="chatgpt" className="flex-row border-black/10 dark:border-white/10" style={{ background: PAGE, color: TEXT }}>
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
            <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-4">
              <div className="mx-auto flex max-w-[768px] flex-col gap-6 pt-4 pb-6">
                {messages.map((m) =>
                  m.role === "user" ? (
                    <Message key={m.id} variant="bubble" extension={VIEW} content={m.doc} markdown={m.markdown} />
                  ) : (
                    <div key={m.id}>
                      <Message extension={VIEW} markdown={m.markdown ?? ""} streaming={m.streaming} />
                      {!m.streaming && (
                        <div className="-ml-2 mt-2 flex items-center" style={{ color: SECONDARY }} aria-hidden>
                          {[SFDocumentOnDocument, SFHandThumbsup, SFHandThumbsdown, SFSpeakerWave2, SFArrowClockwise].map((Icon, i) => (
                            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of icons
                            <span key={i} className="flex size-8 items-center justify-center rounded-lg">
                              <Icon size={18} />
                            </span>
                          ))}
                        </div>
                      )}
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
