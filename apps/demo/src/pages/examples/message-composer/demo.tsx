import * as React from "react";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/message-composer";

const people = [
  { id: "ada", name: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", name: "Grace Hopper", detail: "Compilers" },
  { id: "alan", name: "Alan Turing", detail: "Research" },
];

export function MessageComposerDemo() {
  const [messages, setMessages] = React.useState<string[]>([]);
  return (
    // Lists in the box keep the 0.125rem between items they had while --editor-list-item-gap ignored its --editor-block-gap: 0.
    <div className="flex w-full max-w-xl flex-col gap-3 [--editor-list-item-gap:0.125rem]">
      {messages.map((text, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <p key={i} className="self-end rounded-2xl bg-muted px-3.5 py-2 text-sm whitespace-pre-wrap">
          {text}
        </p>
      ))}
      <MessageComposer placeholder="Message" onSend={(text) => setMessages((m) => [...m, text])}>
        <MentionMenu people={people} />
      </MessageComposer>
    </div>
  );
}
