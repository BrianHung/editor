import { Chat } from "@ai-sdk/react";
import type { UIMessageChunk } from "ai";
import { expect, test } from "vitest";
import { mockChatTransport } from "../apps/demo/registry/mock-chat-transport";

const transport = (delay = 0, reply = "Hello **world**") => mockChatTransport({ reply: () => reply, chunkSize: 5, delay });
// Long enough (60 chunks, 20ms apart) that a stop after the first text always lands mid-reply, however loaded the machine.
const long = "Hello **world**".repeat(20);

async function read(stream: ReadableStream<UIMessageChunk>) {
  const chunks: UIMessageChunk[] = [];
  for (const reader = stream.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) return chunks;
    chunks.push(value);
  }
}

test("the reply streams as a UI message", async () => {
  const chunks = await read(
    await transport().sendMessages({ trigger: "submit-message", chatId: "chat", messageId: undefined, messages: [], abortSignal: undefined }),
  );
  expect(chunks.map((c) => c.type)).toEqual(["start", "text-start", "text-delta", "text-delta", "text-delta", "text-end", "finish"]);
  expect(chunks.flatMap((c) => (c.type === "text-delta" ? [c.delta] : [])).join("")).toBe("Hello **world**");
});

test("stop() ends a reply and resolves the send", async () => {
  // stop() ends a streaming reply: the chat is ready, the reply keeps what came, and the send resolves
  const chat = new Chat({ transport: transport(20, long) });
  const sent = chat.sendMessage({ text: "Hi" });
  await expect.poll(() => chat.status).toBe("streaming");
  await expect.poll(() => chat.messages.at(-1)?.parts.some((part) => part.type === "text" && part.text)).toBe(true);
  await chat.stop();
  await sent;
  expect(chat.status).toBe("ready");
  const reply = chat.messages.at(-1);
  expect(reply?.role).toBe("assistant");
  const text = reply?.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("") ?? "";
  expect(text.length).toBeGreaterThan(0);
  expect(long.startsWith(text)).toBe(true);
  expect(text.length).toBeLessThan(long.length);
});
