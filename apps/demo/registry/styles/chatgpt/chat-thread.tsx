// chatgpt's copy of registry/chat-thread.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
"use client";

import type { SentAttachment, SentMessage } from "@editor-components/composer";
import type { Extension } from "@editor-components/core";
import { usePhrase } from "@editor-components/react";
import type { Node } from "prosemirror-model";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { Message } from "@/registry/styles/chatgpt/message";
import { cn } from "@/lib/utils";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";

/**
 * A message of a conversation: yours as the box's document and the files sent with it, or Markdown,
 * as a reply comes; `streaming` while more of it is coming.
 */
export interface ChatTurn {
  id: number;
  role: "user" | "assistant";
  doc?: Node | undefined;
  files?: readonly SentAttachment[] | undefined;
  markdown?: string | undefined;
  streaming?: boolean | undefined;
}

/** How many characters each tick of the stream adds: a model's tokens, a few characters each. */
const TOKENS = [3, 5, 2, 4, 6, 3];

/**
 * A conversation with a stand-in model: each message sent gets `reply`, streamed in a tick at a
 * time, which `stop` ends where it is. The stream stops if the component goes. Swap it for the AI
 * SDK's `useChat` to talk to a real one.
 */
export function useSimulatedChat(initial: ChatTurn[], reply: string) {
  const [messages, setMessages] = useState(initial);
  const current = useRef<{ id: number; at: number; timer: ReturnType<typeof setInterval> } | null>(null);
  useEffect(() => () => clearInterval(current.current?.timer), []);
  const write = (id: number, at: number, done: boolean) =>
    setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, markdown: reply.slice(0, at), streaming: !done } : m)));
  const stop = () => {
    const stream = current.current;
    if (!stream) return;
    clearInterval(stream.timer);
    current.current = null;
    write(stream.id, stream.at, true);
  };
  const send = ({ doc, attachments }: Pick<SentMessage, "doc" | "attachments">) => {
    stop();
    const id = Date.now();
    setMessages((m) => [...m, { id, role: "user", doc, files: attachments }, { id: id + 1, role: "assistant", markdown: "", streaming: true }]);
    let tick = 0;
    const stream = {
      id: id + 1,
      at: 0,
      timer: setInterval(() => {
        stream.at = Math.min(reply.length, stream.at + (TOKENS[tick++ % TOKENS.length] ?? 4));
        write(stream.id, stream.at, stream.at === reply.length);
        if (stream.at === reply.length) {
          clearInterval(stream.timer);
          current.current = null;
        }
      }, 30),
    };
    current.current = stream;
  };
  return { messages, send, stop, streaming: messages.some((m) => m.streaming) };
}

/** How a sent file's card looks: its class, an icon before its name, and the kind of file under it. */
export interface SentFilesLook {
  /** Each file's card. */
  itemClassName?: string | undefined;
  icon?: ReactNode | undefined;
  kind: (file: SentAttachment) => ReactNode;
}

/** The files a message went with, as cards over its bubble at the end of the row; pasted text by its first line. */
export function SentFiles({
  files,
  icon,
  kind,
  itemClassName,
  className,
  ...props
}: ComponentProps<"ul"> & SentFilesLook & { files: readonly SentAttachment[] | undefined }) {
  const say = usePhrase();
  if (!files?.length) return null;
  return (
    <ul data-slot="chat-thread-files" aria-label={say("Files sent")} className={cn("flex flex-wrap justify-end gap-2 self-end", className)} {...props}>
      {files.map((file) => {
        const name = (file.pasted && file.text?.split("\n").find((line) => line.trim())) || file.name;
        return (
          <li key={file.id} data-slot="chat-thread-file" aria-label={name} className={itemClassName}>
            {icon}
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-medium text-sm">{name}</span>
              <span className="truncate text-xs opacity-60">{kind(file)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Whether a sent message has text for a bubble: one that was only a file has none. */
const hasText = (turn: ChatTurn) => !!turn.markdown || (!!turn.doc && turn.doc.textContent.trim() !== "");

export interface ChatThreadProps extends Omit<ComponentProps<"div">, "children"> {
  messages: readonly ChatTurn[];
  /** The messages' schema and views: `messageView` with the box's options. */
  extensions: Extension;
  /** How the files sent with a message look. */
  files: SentFilesLook;
  /** Under a reply: its actions, once it has ended, and whatever marks the `last` one. */
  replyFooter?: ((turn: ChatTurn, last: boolean) => ReactNode) | undefined;
}

/**
 * A conversation, newest at the bottom and kept in view as a reply grows: your messages in bubbles
 * at the end of the row under the files they went with, replies as text across it.
 */
export function ChatThread({ messages, extensions, files, replyFooter, className, ref, ...props }: ChatThreadProps) {
  const list = useRef<HTMLDivElement>(null);
  const listRef = useMergedDOMRefs(list ?? null, ref ?? null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scrolls as the messages change
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [messages]);
  return (
    <div ref={listRef} data-slot="chat-thread" className={cn("min-h-0 flex-1 overflow-y-auto px-4", className)} {...props}>
      <div className="mx-auto flex max-w-3xl flex-col gap-6 pt-4 pb-6">
        {messages.map((m, index) =>
          m.role === "user" ? (
            <div key={m.id} data-slot="chat-thread-turn" data-role="user" className="flex flex-col gap-2">
              <SentFiles files={m.files} {...files} />
              {hasText(m) && <Message variant="bubble" extensions={extensions} content={m.doc} markdownSource={m.markdown} />}
            </div>
          ) : (
            <div key={m.id} data-slot="chat-thread-turn" data-role="assistant">
              <Message extensions={extensions} markdownSource={m.markdown ?? ""} streaming={m.streaming} />
              {replyFooter?.(m, index === messages.length - 1)}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
