import { AiChat } from "@/components/ai-chat";
import { mockChatTransport } from "@/components/mock-chat-transport";

const SAMPLE = [
  "Here's a function that runs once the calls **stop**:",
  "",
  "```ts",
  "function debounce<T extends unknown[]>(fn: (...args: T) => void, ms: number) {",
  "  let timer: ReturnType<typeof setTimeout> | undefined;",
  "  return (...args: T) => {",
  "    clearTimeout(timer);",
  "    timer = setTimeout(() => fn(...args), ms);",
  "  };",
  "}",
  "```",
  "",
  "- Each call **cancels** the one before it",
  "- `ms` is how long the calls must stop for",
].join("\n");

const transport = mockChatTransport({ reply: () => SAMPLE });

/** A chat that answers in the browser: send a message, attach a file, stop a reply while it streams. */
export function AiChatDemo() {
  return <AiChat className="h-[28rem] w-full max-w-xl" transport={transport} />;
}
