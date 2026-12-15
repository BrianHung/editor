import type { UIMessageChunk } from "ai";
import { expect, test } from "vitest";
import { mockChatTransport } from "../apps/demo/registry/mock-chat-transport";

const send = (signal?: AbortSignal) =>
  mockChatTransport({ reply: () => "Hello **world**", chunkSize: 5, delay: 0 }).sendMessages({
    trigger: "submit-message",
    chatId: "chat",
    messageId: undefined,
    messages: [],
    abortSignal: signal,
  });

async function read(stream: ReadableStream<UIMessageChunk>) {
  const chunks: UIMessageChunk[] = [];
  for (const reader = stream.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) return chunks;
    chunks.push(value);
  }
}

test("the reply streams as a UI message: start, its text in deltas, end, finish", async () => {
  const chunks = await read(await send());
  expect(chunks.map((c) => c.type)).toEqual(["start", "text-start", "text-delta", "text-delta", "text-delta", "text-end", "finish"]);
  expect(chunks.flatMap((c) => (c.type === "text-delta" ? [c.delta] : [])).join("")).toBe("Hello **world**");
});

test("an aborted request stops at the next chunk, without finishing", async () => {
  const controller = new AbortController();
  const stream = await send(controller.signal);
  controller.abort();
  const chunks = await read(stream);
  expect(chunks.map((c) => c.type)).toEqual(["start", "text-start"]);
});
