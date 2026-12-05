import { Mic, Plus } from "lucide-react";
import { useState } from "react";
import { MessageComposer } from "@/components/ui/message-composer";

export function ChatGPTScene() {
  const [sent, setSent] = useState<string[]>([]);
  return (
    <div className="look-chatgpt flex flex-col items-center gap-7 bg-white px-6 py-14">
      <h2 className="font-medium text-[#0d0d0d] text-[1.75rem]">{sent.length ? sent.at(-1) : "What can I help with?"}</h2>
      <MessageComposer
        placeholder="Ask anything"
        onSend={(t) => setSent((s) => [...s, t])}
        className="w-full max-w-[768px] flex-row items-end [&>[data-slot=editor-content]]:min-w-0 [&>[data-slot=editor-content]]:flex-1 [&>[data-slot=editor-content]]:py-1.5 [&>div:last-child]:contents [&>div:last-child>div]:contents"
        actions={
          <>
            <button
              type="button"
              aria-label="Add photos and files"
              className="order-first inline-flex size-9 items-center justify-center rounded-full text-[#0d0d0d] hover:bg-[#f3f3f3]"
            >
              <Plus className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Dictate"
              className="ml-auto inline-flex size-9 items-center justify-center rounded-full text-[#0d0d0d] hover:bg-[#f3f3f3]"
            >
              <Mic className="size-[1.1rem]" />
            </button>
          </>
        }
      />
    </div>
  );
}
