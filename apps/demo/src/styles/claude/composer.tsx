import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFFolder } from "sf-symbols-lib/monochrome/SFFolder";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFGlobe } from "sf-symbols-lib/monochrome/SFGlobe";
import { SFLightbulb } from "sf-symbols-lib/monochrome/SFLightbulb";
import { SFBooksVertical } from "sf-symbols-lib/monochrome/SFBooksVertical";
import { SFPuzzlepiece } from "sf-symbols-lib/monochrome/SFPuzzlepiece";
import { SFCameraViewfinder } from "sf-symbols-lib/monochrome/SFCameraViewfinder";
import { SFPaperclip } from "sf-symbols-lib/monochrome/SFPaperclip";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
  EditorSubmenu,
  EditorSubmenuTrigger,
} from "@/components/ui/editor-menu";
import { MessageComposer } from "@/components/ui/message-composer";
import type { StyleComposerProps } from "../style";
import { TEXT, HOVER } from "./colors";

const ICON = `inline-flex size-7 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#2c84db] ${HOVER}`;

export function ClaudeComposer({ placeholder = "How can I help you today?", onSend, children }: StyleComposerProps) {
  return (
    <MessageComposer
      placeholder={placeholder}
      onSend={onSend}
      className="min-h-[103px] w-full"
      sendIcon={<SFArrowUp size={14} />}
      actions={
        <span className="flex w-full items-center gap-1" style={{ color: TEXT }}>
          <EditorMenu>
            <EditorMenuTrigger
              aria-label="Add files, connectors, and more"
              className={`${ICON} data-popup-open:bg-[light-dark(rgb(0_0_0/0.075),rgb(255_255_255/0.075))]`}
            >
              <SFPlus size={14} />
            </EditorMenuTrigger>
            <EditorMenuContent className="w-[232px]">
              <EditorMenuItem icon={<SFPaperclip size={15} />} shortcut="⌘U">
                Upload or add files
              </EditorMenuItem>
              <EditorMenuItem icon={<SFCameraViewfinder size={15} />}>Take a screenshot</EditorMenuItem>
              <EditorMenuSeparator />
              <EditorSubmenu>
                <EditorSubmenuTrigger icon={<SFPuzzlepiece size={15} />}>Connectors</EditorSubmenuTrigger>
                <EditorMenuContent side="right" align="start" sideOffset={8} className="w-[200px]">
                  <EditorMenuItem icon={<SFFolder size={15} />}>Drive</EditorMenuItem>
                  <EditorMenuItem icon={<SFBooksVertical size={15} />}>Docs</EditorMenuItem>
                </EditorMenuContent>
              </EditorSubmenu>
              <EditorMenuSeparator />
              <EditorMenuItem icon={<SFLightbulb size={15} />}>Research</EditorMenuItem>
              <EditorMenuItem icon={<SFGlobe size={15} />}>Web search</EditorMenuItem>
            </EditorMenuContent>
          </EditorMenu>
          <button type="button" aria-label="Dictate" className={`ml-auto ${ICON}`}>
            <SFMicrophone size={15} />
          </button>
        </span>
      }
    >
      {children}
    </MessageComposer>
  );
}
