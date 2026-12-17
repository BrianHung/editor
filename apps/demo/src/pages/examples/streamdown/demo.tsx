import { AiChat } from "@/components/ai-chat";
import { mockChatTransport } from "@/components/mock-chat-transport";
import { StreamdownReply } from "@/components/streamdown-reply";

const REPLY = [
  "Three ways to wait for calls to stop, from the [Lodash docs](https://lodash.com/docs/#debounce):",
  "",
  "| Option | Runs | When |",
  "| --- | --- | --- |",
  "| `leading` | once | at the first call |",
  "| `trailing` | once | after the calls stop |",
  "| `maxWait` | at most every *n* ms | while calls keep coming |",
  "",
  "```ts",
  "const save = debounce(() => persist(doc), 500, { maxWait: 2000 });",
  "```",
  "",
  "> **Copy to composer** puts this reply in the box as nodes: its code block, quote and marks.",
].join("\n");

const transport = mockChatTransport({ reply: () => REPLY });

/** Replies drawn by Streamdown with the editor's code block, links and tables, beside your turns drawn by `Message`. */
export function StreamdownDemo() {
  return (
    <AiChat
      className="h-[32rem] w-full max-w-xl"
      transport={transport}
      renderReply={(markdown, streaming) => <StreamdownReply markdown={markdown} streaming={streaming} />}
    />
  );
}
