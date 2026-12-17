import { type ChatTransport, simulateReadableStream, type UIMessage, type UIMessageChunk } from "ai";

export interface MockChatTransportOptions {
  /** The reply to the conversation so far, as Markdown. */
  reply: (messages: UIMessage[]) => string;
  /** Characters a chunk. Default 4. */
  chunkSize?: number | undefined;
  /** Milliseconds between chunks. Default 24. */
  delay?: number | undefined;
}

/**
 * A `ChatTransport` that answers in the browser, streaming `reply` a few characters at a time as a
 * model does, with no server and no API key. For a real model, give `useChat` a
 * `DefaultChatTransport` instead.
 */
export function mockChatTransport({ reply, chunkSize = 4, delay = 24 }: MockChatTransportOptions): ChatTransport<UIMessage> {
  return {
    async sendMessages({ messages }) {
      const text = reply(messages);
      const deltas: UIMessageChunk[] = [];
      for (let at = 0; at < text.length; at += chunkSize) deltas.push({ type: "text-delta", id: "reply", delta: text.slice(at, at + chunkSize) });
      const chunks: UIMessageChunk[] = [
        { type: "start" },
        { type: "text-start", id: "reply" },
        ...deltas,
        { type: "text-end", id: "reply" },
        { type: "finish" },
      ];
      return simulateReadableStream({ chunks, chunkDelayInMs: delay });
    },
    async reconnectToStream() {
      return null;
    },
  };
}
