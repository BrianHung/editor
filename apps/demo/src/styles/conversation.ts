import type { SentAttachment } from "@editor-components/composer";
import type { Node } from "prosemirror-model";
import { useEffect, useRef, useState } from "react";

/**
 * A message: your own as the box's document and the files sent with it, or Markdown, as a reply
 * comes; `streaming` while more of it is coming.
 */
export type Turn = {
  id: number;
  role: "user" | "assistant";
  doc?: Node | undefined;
  files?: readonly SentAttachment[] | undefined;
  markdown?: string | undefined;
  streaming?: boolean | undefined;
};

/** How many characters each tick of the stream adds: a model's tokens, a few characters each. */
const TOKENS = [3, 5, 2, 4, 6, 3];

/**
 * A scene's conversation: each message sent gets `reply`, streamed in a tick at a time, which `stop`
 * ends where it is. The stream stops if the scene goes.
 */
export function useConversation(initial: Turn[], reply: string) {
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
  const send = ({ doc, attachments }: { doc: Node; attachments?: readonly SentAttachment[] | undefined }) => {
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
