import * as React from "react";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import { people } from "@/styles/people";

export function Chat() {
  const [messages, setMessages] = React.useState<{ id: number; text: string }[]>([{ id: 0, text: "Hi! Type a message, or @gr to mention someone." }]);
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
      <div className="flex min-h-40 flex-col justify-end gap-2">
        {messages.map((m) => (
          <p key={m.id} className="w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl bg-muted px-3.5 py-2 text-[15px]">
            {m.text}
          </p>
        ))}
      </div>
      <MessageComposer placeholder="Message" onSend={(text) => setMessages((ms) => [...ms, { id: Date.now(), text }])}>
        <MentionMenu people={people} />
      </MessageComposer>
    </div>
  );
}
