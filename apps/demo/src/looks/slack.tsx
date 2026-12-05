import { AtSign, Paperclip, Plus, SendHorizontal, Smile } from "lucide-react";
import { useState } from "react";
import { FormattingToolbar } from "@/components/ui/formatting-toolbar";
import { MentionMenu } from "@/components/ui/mention-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import { people } from "./people";

const icon = "inline-flex size-7 items-center justify-center rounded text-[#616061] hover:bg-[rgb(29_28_29/0.06)]";

export function SlackScene() {
  const [messages, setMessages] = useState([{ id: 0, text: "Shipping the editor gallery today 🎉" }]);
  return (
    <div className="look-slack flex flex-col gap-3 bg-white px-5 py-6 text-[#1d1c1d] text-[15px]">
      {messages.map((m) => (
        <div key={m.id} className="flex gap-2">
          <span className="flex size-9 flex-none items-center justify-center rounded bg-[#e8912d] font-bold text-white">A</span>
          <div>
            <div>
              <b>Ada Lovelace</b> <span className="text-[#616061] text-xs">10:42 AM</span>
            </div>
            <p className="whitespace-pre-wrap">{m.text}</p>
          </div>
        </div>
      ))}
      <MessageComposer
        placeholder="Message #general"
        onSend={(t) => setMessages((m) => [...m, { id: m.length, text: t }])}
        header={<FormattingToolbar marks={["strong", "em", "strike", "code"]} className="rounded-t-lg bg-[#f8f8f8] px-1.5 py-1" />}
        actions={
          <>
            <button type="button" aria-label="Attach" className={`${icon} rounded-full bg-[rgb(29_28_29/0.06)]`}>
              <Plus className="size-4" />
            </button>
            <button type="button" aria-label="Emoji" className={icon}>
              <Smile className="size-4" />
            </button>
            <button type="button" aria-label="Mention someone" className={icon}>
              <AtSign className="size-4" />
            </button>
            <button type="button" aria-label="Upload" className={icon}>
              <Paperclip className="size-4" />
            </button>
          </>
        }
        sendIcon={<SendHorizontal className="size-4" />}
        className="[&>div:last-child]:px-1.5 [&>div:last-child]:pb-1.5"
      >
        <MentionMenu people={people} />
      </MessageComposer>
    </div>
  );
}
