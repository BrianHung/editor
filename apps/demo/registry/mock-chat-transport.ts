import type { ChatTransport, UIMessage, UIMessageChunk } from "ai";

export interface MockChatTransportOptions {
  /** The reply to the conversation so far, as Markdown. */
  reply: (messages: UIMessage[]) => string;
  /** Characters a chunk. Default 4. */
  chunkSize?: number;
  /** Milliseconds between chunks. Default 24. */
  delay?: number;
}

/**
 * A `ChatTransport` that answers in the browser, streaming `reply` a few characters at a time as a
 * model does, with no server and no API key. For a real model, give `useChat` a
 * `DefaultChatTransport` instead.
 */
export function mockChatTransport({ reply, chunkSize = 4, delay = 24 }: MockChatTransportOptions): ChatTransport<UIMessage> {
  return {
    async sendMessages({ messages, abortSignal }) {
      const text = reply(messages);
      let at = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;
      return new ReadableStream<UIMessageChunk>({
        start(controller) {
          controller.enqueue({ type: "start" });
          controller.enqueue({ type: "text-start", id: "reply" });
        },
        pull(controller) {
          return new Promise<void>((resolve) => {
            timer = setTimeout(() => {
              if (abortSignal?.aborted) controller.close();
              else if (at < text.length) {
                controller.enqueue({ type: "text-delta", id: "reply", delta: text.slice(at, at + chunkSize) });
                at += chunkSize;
              } else {
                controller.enqueue({ type: "text-end", id: "reply" });
                controller.enqueue({ type: "finish" });
                controller.close();
              }
              resolve();
            }, delay);
          });
        },
        cancel() {
          clearTimeout(timer);
        },
      });
    },
    async reconnectToStream() {
      return null;
    },
  };
}
