import { useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFMagnifyingglass } from "sf-symbols-lib/monochrome/SFMagnifyingglass";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFPhoto } from "sf-symbols-lib/monochrome/SFPhoto";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import { EditorMenu, EditorMenuContent, EditorMenuItem, EditorMenuSeparator, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import type { StyleComposerProps } from "../style";
import { TEXT, SECONDARY, HOVER } from "./colors";

const ICON = `inline-flex size-9 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff] ${HOVER}`;

export function ChatGPTComposer({ placeholder = "Ask anything", onSend, children }: StyleComposerProps) {
  // The menu opens against the whole box, as wide as it, not against the `+`.
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  return (
    <div ref={setBox} className="w-full">
      <MessageComposer
        placeholder={placeholder}
        onSend={onSend}
        className="min-h-[127px] w-full"
        sendIcon={<SFArrowUp size={16} />}
        actions={
          <span className="flex w-full items-center gap-1" style={{ color: SECONDARY }}>
            <EditorMenu>
              <EditorMenuTrigger
                aria-label="Add photos, files, and tools"
                className={`${ICON} data-popup-open:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]`}
              >
                <SFPlus size={18} />
              </EditorMenuTrigger>
              <EditorMenuContent anchor={box} side="top" sideOffset={8} className="w-(--anchor-width)">
                <EditorMenuItem icon={<SFPaperclip size={18} />} description="Upload from computer">
                  Add photos & files
                </EditorMenuItem>
                <EditorMenuSeparator />
                <EditorMenuItem icon={<SFPhoto size={18} />} description="Visualize anything">
                  Create image
                </EditorMenuItem>
                <EditorMenuItem icon={<SFLightbulb size={18} />} description="Think longer for better answers">
                  Thinking
                </EditorMenuItem>
                <EditorMenuItem icon={<SFMagnifyingglass size={18} />} description="Get a detailed report">
                  Deep research
                </EditorMenuItem>
                <EditorMenuItem icon={<SFGlobe size={18} />} description="Find real-time news and info">
                  Web search
                </EditorMenuItem>
              </EditorMenuContent>
            </EditorMenu>
            <span className="ml-auto px-2 text-[14px]" aria-hidden>
              <span style={{ color: TEXT }}>GPT</span> Auto
            </span>
            <button type="button" aria-label="Dictate" className={ICON}>
              <SFMicrophone size={16} />
            </button>
          </span>
        }
      >
        {children}
      </MessageComposer>
    </div>
  );
}
