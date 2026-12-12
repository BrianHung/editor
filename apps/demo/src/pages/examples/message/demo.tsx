import { defineComposer } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import type { Node } from "prosemirror-model";
import * as React from "react";
import { defineMessageView, Message } from "@/components/message";
import { defineMessage, MessageComposer } from "@/components/message-composer";

/** Every message is drawn with this: the box's nodes and marks, their Markdown, and code blocks with Copy. Made once. */
const view = defineMessageView();

/** A reply, as a model might write it: Markdown, a few characters at a time. */
const REPLY = [
  "Here's a short way to **debounce** a function: wait until the calls stop, then run it once.",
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
  "- Each call *cancels* the one before it",
  "- `ms` is how long the calls must stop for",
].join("\n");

/** The reply, streaming in a few characters every 30ms from when it mounts. */
function Reply() {
  const [at, setAt] = React.useState(0);
  const done = at >= REPLY.length;
  React.useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setAt(Math.min(REPLY.length, at + 4)), 30);
    return () => clearTimeout(timer);
  }, [at, done]);
  return <Message extension={view} markdown={REPLY.slice(0, at)} streaming={!done} />;
}

/**
 * A conversation: your message in a bubble, as the box wrote it, and a reply that streams in as
 * Markdown under a caret. The finished blocks stay as they are while the next one is written.
 */
export function MessageDemo() {
  const [run, setRun] = React.useState(0);
  const [extension] = React.useState(() => union(defineComposer(), defineMessage()));
  const [sent, setSent] = React.useState<Node | string>("How do I debounce a function?");
  return (
    <div className="flex w-full max-w-xl flex-col gap-6">
      <Message variant="bubble" extension={view} {...(typeof sent === "string" ? { markdown: sent } : { content: sent })} />
      <Reply key={run} />
      <Editor.Root extension={extension}>
        <MessageComposer
          placeholder="Ask again"
          onSend={({ doc }) => {
            setSent(doc);
            setRun((run) => run + 1);
          }}
        >
          <MessageComposer.Content />
          <MessageComposer.Footer>
            <MessageComposer.Start />
            <MessageComposer.End>
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
        </MessageComposer>
      </Editor.Root>
    </div>
  );
}
