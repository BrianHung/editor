import * as React from "react";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/ui/message-composer";

const people = [
  { id: "ada", name: "Ada Lovelace", detail: "Engineering" },
  { id: "grace", name: "Grace Hopper", detail: "Compilers" },
  { id: "alan", name: "Alan Turing", detail: "Research" },
];

export function MessageComposerDemo() {
  const [messages, setMessages] = React.useState<string[]>([]);
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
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
