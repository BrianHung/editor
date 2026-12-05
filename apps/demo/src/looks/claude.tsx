import { ChevronDown, Plus, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { MessageComposer } from "@/components/ui/message-composer";

const icon = "inline-flex size-8 items-center justify-center rounded-lg border border-[rgb(31_30_29/0.12)] text-[#73726c] hover:bg-[#f5f4ed]";

export function ClaudeScene() {
  const [sent, setSent] = useState<string[]>([]);
  return (
    <div className="look-claude flex flex-col items-center gap-8 bg-[#faf9f5] px-6 py-14">
      <h2 className="font-serif text-[#3d3d3a] text-[2.25rem] tracking-[-0.01em]">{sent.length ? sent.at(-1) : "How was your day?"}</h2>
      <MessageComposer
        placeholder="How can I help you today?"
        onSend={(t) => setSent((s) => [...s, t])}
        className="w-full max-w-[672px]"
        actions={
          <>
            <button type="button" aria-label="Add files" className={icon}>
              <Plus className="size-4" />
            </button>
            <button type="button" aria-label="Tools" className={icon}>
              <SlidersHorizontal className="size-4" />
            </button>
            <span className="ml-auto flex items-center gap-1 pr-1 text-[#73726c] text-sm">
              Model <ChevronDown className="size-3.5" />
            </span>
          </>
        }
      />
    </div>
  );
}
