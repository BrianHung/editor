import { Priority, defineKeymap, getText, union, withPriority } from "@editor-components/core";
import { splitListItem } from "@editor-components/extensions";
import { defaultMentionKinds } from "@editor-components/mentions";
import { defineNodeComponent, useCommand, useEditorState, useEditorView } from "@editor-components/react";
import type { Command as PMCommand } from "prosemirror-state";
import { Children, isValidElement, useEffect, useRef, useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFWaveform } from "sf-symbols-lib/monochrome/SFWaveform";
import { SFXmarkCircleFill } from "sf-symbols-lib/monochrome/SFXmarkCircleFill";
import { EditorMenu, EditorMenuContent, EditorMenuItem, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { MentionMenu } from "@/components/ui/mention-menu";
import { defineMessage, MessageComposer, send } from "@/components/ui/message-composer";
import type { StyleComposerProps } from "../style";
import { HOVER } from "./colors";
import { ChatGPTMention, type Command, CommandMenu, insertApp, TOOLS, type Tool, ToolMenu } from "./menus";

const ICON = `inline-flex size-9 flex-none items-center justify-center rounded-full text-(--editor-foreground) outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff] ${HOVER}`;
const EFFORTS = ["Light", "Medium", "High", "Extra High", "Max"];

/**
 * ChatGPT's box: one line, `+` and the text and the model, mic and send in a row, until the text
 * needs a second line; then the text gets the top row to itself, and keeps it until the box is
 * emptied. `@` and `+` offer tools and apps, `/` commands, each as wide as the box.
 */
export function ChatGPTComposer({ placeholder = "Ask anything", onSend, menuSide = "top", children }: StyleComposerProps & { menuSide?: "top" | "bottom" }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [effort, setEffort] = useState("Medium");
  const [modelOpen, setModelOpen] = useState(false);
  const latest = useRef({ onSend, tool });
  useEffect(() => {
    latest.current = { onSend, tool };
  });
  const [extension] = useState(() => {
    // Backspace in an empty box takes the tool off, as the pill's own button does.
    const dropTool: PMCommand = (state) => {
      if (!latest.current.tool || state.doc.content.size > 2) return false;
      setTool(null);
      return true;
    };
    return union(
      // Enter sends, so Shift+Enter is what continues a list.
      withPriority(defineKeymap({ Backspace: dropTool, "Shift-Enter": splitListItem() }), Priority.highest),
      withPriority(defineNodeComponent("mention", ChatGPTMention), Priority.high),
      defineMessage({
        placeholder,
        onSend: (text) => latest.current.onSend(text),
        emoji: false,
        mentions: { selectable: false, kinds: { ...defaultMentionKinds, app: { prefix: "" } } },
      }),
    );
  });

  // The text keeps the caret when a menu closes, as it does in the app, not the button that opened it.
  const backToText = () => box?.querySelector<HTMLElement>("[data-slot=editor-content]") ?? true;
  const pick = (picked: Tool, view?: import("prosemirror-view").EditorView) => {
    if (picked.kind === "tool") setTool(picked);
    else if (picked.kind === "app" && view) insertApp(picked, view);
  };
  const run = (command: Command) => {
    if (command.tool) setTool(command.tool);
    if (command.more) setModelOpen(true);
  };

  return (
    <div ref={setBox} data-expanded={expanded ? "" : undefined} className="w-full">
      <MessageComposer
        extension={extension}
        placeholder={placeholder}
        onSend={onSend}
        className="flex-row flex-wrap items-center border-0 [&_[data-slot=message-composer-actions]]:contents [&_[data-slot=message-composer-footer]]:contents"
        contentClassName={expanded ? "order-first mx-[10px] mt-[7px] mb-4 basis-full" : "mx-1 min-w-0 py-[5px]"}
        sendButton={<SendOrVoice onSend={onSend} tool={tool} />}
        actions={
          <>
            <Expander expanded={expanded} onChange={setExpanded} />
            <EditorMenu>
              <EditorMenuTrigger
                aria-label="Add files and more"
                className={`${ICON} order-first data-popup-open:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]`}
              >
                <SFPlus size={18} />
              </EditorMenuTrigger>
              <EditorMenuContent
                finalFocus={backToText}
                anchor={box}
                side={menuSide}
                sideOffset={4}
                className="max-h-[min(var(--available-height),378px)] w-(--anchor-width) text-[14px] leading-5"
              >
                {TOOLS.filter((t) => t.kind !== "app").map((t) => (
                  <EditorMenuItem key={t.id} icon={<t.icon size={18} />} description={t.description} onClick={() => pick(t)}>
                    {t.label}
                  </EditorMenuItem>
                ))}
              </EditorMenuContent>
            </EditorMenu>
            {tool && <ToolPill tool={tool} onRemove={() => setTool(null)} />}
            <EditorMenu open={modelOpen} onOpenChange={setModelOpen}>
              <EditorMenuTrigger
                aria-label="Select ChatGPT model"
                className={`ml-auto inline-flex h-9 flex-none items-center gap-1.5 rounded-full pr-3 pl-4 text-(--editor-muted) outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff] ${HOVER}`}
              >
                {effort}
                <SFChevronDown size={11} />
              </EditorMenuTrigger>
              <EditorMenuContent finalFocus={backToText} side={menuSide} align="end" sideOffset={4} className="w-60">
                <EditorMenuRadioGroup value={effort} onValueChange={(v) => setEffort(v as string)}>
                  {EFFORTS.map((e) => (
                    <EditorMenuRadioItem key={e} value={e}>
                      {e}
                    </EditorMenuRadioItem>
                  ))}
                </EditorMenuRadioGroup>
              </EditorMenuContent>
            </EditorMenu>
            <button type="button" aria-label="Dictate" onMouseDown={(e) => e.preventDefault()} className={ICON}>
              <SFMicrophone size={17} />
            </button>
          </>
        }
      >
        <ToolMenu anchor={box} onPick={pick} />
        <CommandMenu anchor={box} onPick={run} />
        {/* `@` offers tools and apps here, not people. */}
        {Children.toArray(children).filter((child) => !(isValidElement(child) && child.type === MentionMenu))}
      </MessageComposer>
    </div>
  );
}

/** The text's top row: taken once it runs past a line, given back when the box is emptied. */
function Expander({ expanded, onChange }: { expanded: boolean; onChange: (expanded: boolean) => void }) {
  const view = useEditorView();
  const empty = useEditorState((state) => state.doc.content.size <= 2);
  const breaks = useEditorState((state) => getText(state.doc, "\n").includes("\n"));
  // Wrapping shows only in the layout, so the height is read after every render: one line is 36px.
  useEffect(() => {
    if (empty) onChange(false);
    else if (!expanded && view && (breaks || view.dom.scrollHeight > 40)) onChange(true);
  });
  return null;
}

/** Send while there's text; the voice button while the box is empty, unless a tool is on. */
function SendOrVoice({ onSend, tool }: { onSend: (text: string) => void; tool: Tool | null }) {
  const empty = useEditorState((state) => !state.doc.textContent.trim() && !state.doc.firstChild?.firstChild);
  const run = useCommand();
  const button =
    "ml-1 inline-flex size-(--editor-send-size) flex-none items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff] focus-visible:ring-offset-1 disabled:opacity-50";
  if (empty && !tool)
    return (
      <button type="button" aria-label="Start Voice" onMouseDown={(e) => e.preventDefault()} className={button}>
        <SFWaveform size={18} />
      </button>
    );
  return (
    <button type="button" aria-label="Send" disabled={empty} onMouseDown={(e) => e.preventDefault()} onClick={() => run(send(onSend))} className={button}>
      <SFArrowUp size={16} />
    </button>
  );
}

/** A tool that's on: its icon and name, which turn into a remove button under the pointer. */
function ToolPill({ tool, onRemove }: { tool: Tool; onRemove: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Remove ${tool.pill ?? tool.label}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onRemove}
      className={`group/pill order-first inline-flex h-9 flex-none items-center gap-1 rounded-full pr-3 pl-3.5 text-(--editor-muted) outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff] ${HOVER}`}
    >
      <span aria-hidden className="grid size-4 place-items-center">
        <tool.icon size={15} className="col-start-1 row-start-1 group-hover/pill:invisible" />
        <SFXmarkCircleFill size={15} className="invisible col-start-1 row-start-1 group-hover/pill:visible" />
      </span>
      {tool.pill ?? tool.label}
    </button>
  );
}
