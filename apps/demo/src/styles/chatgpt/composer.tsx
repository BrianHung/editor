import { Popover } from "@base-ui/react/popover";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Slider } from "@base-ui/react/slider";
import { Tooltip } from "@base-ui/react/tooltip";
import { Priority, defineKeymap, getText, union, withPriority } from "@editor-components/core";
import { defaultMentionKinds } from "@editor-components/mentions";
import { defineNodeComponents, useCommand, useEditorState, useEditorView, usePortalContainer } from "@editor-components/react";
import type { Command as PMCommand } from "prosemirror-state";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFWaveform } from "sf-symbols-lib/monochrome/SFWaveform";
import { SFXmarkCircleFill } from "sf-symbols-lib/monochrome/SFXmarkCircleFill";
import { EditorMenu, EditorMenuContent, EditorMenuItem, EditorMenuTrigger } from "@/components/ui/editor-menu";
import { defineMessage, MessageComposer, send } from "@/components/message-composer";
import type { StyleComposerProps } from "../style";
import { HOVER } from "./colors";
import { ChatGPTMention, ChatGPTMenus, type Command, defineChatGPTMenus, EFFORTS, insertApp, SearchHint, TOOLS, type Tool } from "./menus";

const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff]";
/** `+` and the mic: 36px circles, their glyphs in the tertiary text color. */
const ICON = `inline-flex size-9 flex-none items-center justify-center rounded-full text-(--editor-muted) ${RING} ${HOVER}`;
const OPEN = "data-popup-open:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";
const MODELS = [
  { id: "gpt-6.2", label: "GPT-6.2" },
  { id: "gpt-6", label: "GPT-6" },
  { id: "gpt-5.6", label: "GPT-5.6", note: "Leaving on December 23" },
];

/**
 * ChatGPT's box: one line, `+` and the text and the model, mic and send in a row, until the text
 * needs a second line; then the text gets the top row to itself, and keeps it until the box is
 * emptied. `@` and `+` offer tools and apps, `/` commands, each as wide as the box. In a box
 * as narrow as a phone's the model is left to the header, as in the app, so the text has room.
 */
export function ChatGPTComposer({ placeholder = "Ask ChatGPT", onSend, menuSide = "top", children }: StyleComposerProps & { menuSide?: "top" | "bottom" }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [effort, setEffort] = useState(1);
  const run = (command: Command) => {
    if (command.tool) setTool(command.tool);
  };
  // As the picker's @max-[400px]:hidden has it.
  const narrow = () => !!box && box.clientWidth <= 400;
  const latest = useRef({ onSend, tool, run, narrow, effort });
  useEffect(() => {
    latest.current = { onSend, tool, run, narrow, effort };
  });
  const [extension] = useState(() => {
    // Backspace in an empty box takes the tool off, as the pill's own button does.
    const dropTool: PMCommand = (state) => {
      if (!latest.current.tool || state.doc.content.size > 2) return false;
      setTool(null);
      return true;
    };
    return union(
      withPriority(defineKeymap({ Backspace: dropTool }), Priority.highest),
      defineChatGPTMenus({
        onTool: setTool,
        onCommand: (command) => latest.current.run(command),
        effort: () => latest.current.effort,
        onEffort: setEffort,
        // /Model sets the model picker's effort, which a box as narrow as a phone's leaves to the header.
        offers: (command) => !command.model || !latest.current.narrow(),
      }),
      withPriority(defineNodeComponents({ mention: ChatGPTMention }), Priority.high),
      defineMessage({
        placeholder,
        onSend: (text) => latest.current.onSend(text),
        mentions: { selectable: false, kinds: { ...defaultMentionKinds, app: { prefix: "" } } },
      }),
    );
  });

  // The text keeps the caret when a menu closes, as it does in the app, not the button that opened it.
  const backToText = () => box?.querySelector<HTMLElement>("[data-slot=editor-content]") ?? true;

  return (
    <Tooltip.Provider>
      <div ref={setBox} data-expanded={expanded ? "" : undefined} className="@container w-full">
        <MessageComposer
          extension={extension}
          placeholder={placeholder}
          onSend={onSend}
          emoji={false}
          className="flex-row flex-wrap items-center border-0 [&_[data-slot=message-composer-actions]]:contents [&_[data-slot=message-composer-footer]]:contents"
          contentClassName={expanded ? "order-first mx-[10px] mt-[7px] mb-4 basis-full" : "mx-1 min-w-0 py-[5px]"}
          sendButton={<SendOrVoice onSend={onSend} tool={tool} />}
          actions={
            <>
              <Expander expanded={expanded} onChange={setExpanded} />
              <PlusMenu anchor={box} side={menuSide} finalFocus={backToText} onTool={setTool} />
              {tool && <ToolPill tool={tool} onRemove={() => setTool(null)} />}
              <ModelPicker effort={effort} onEffortChange={setEffort} side={menuSide} finalFocus={backToText} />
              <Hint label="Dictate" keys="⌃⇧D">
                <button type="button" aria-label="Dictate" onMouseDown={(e) => e.preventDefault()} className={ICON}>
                  <SFMicrophone size={18} />
                </button>
              </Hint>
            </>
          }
        >
          <ChatGPTMenus anchor={box} side={menuSide} />
          {children}
        </MessageComposer>
      </div>
    </Tooltip.Provider>
  );
}

/** A button's name and its keys, under it, in the app's dark capsule. */
function Hint({ label, keys, children }: { label: string; keys: string; children: ReactElement }) {
  const container = usePortalContainer();
  return (
    <Tooltip.Root>
      <Tooltip.Trigger render={children} />
      <Tooltip.Portal container={container}>
        <Tooltip.Positioner side="bottom" sideOffset={6} className="z-50">
          <Tooltip.Popup className="flex items-center gap-2 rounded-2xl bg-[light-dark(#0d0d0d,#212121)] px-3 py-[5px] font-semibold text-[14px] text-[light-dark(#fff,#ededed)] leading-[18px] shadow-[0_8px_18px_rgb(15_23_42/0.2)]">
            {label}
            <kbd className="flex h-[18px] items-center rounded-lg bg-[light-dark(rgb(255_255_255/0.25),rgb(237_237_237/0.25))] px-1.5 font-sans font-semibold tracking-[-0.15px]">
              {keys}
            </kbd>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** `+`: everything `@` offers, as wide as the box. An app goes in at the caret. */
function PlusMenu({
  anchor,
  side,
  finalFocus,
  onTool,
}: {
  anchor: Element | null;
  side: "top" | "bottom";
  finalFocus: () => HTMLElement | boolean;
  onTool: (tool: Tool) => void;
}) {
  const view = useEditorView();
  const pick = (picked: Tool) => {
    if (picked.kind === "tool") onTool(picked);
    else if (picked.kind === "app" && view) insertApp(picked, view);
  };
  return (
    <EditorMenu>
      <Hint label="Add files and more" keys="@">
        <EditorMenuTrigger aria-label="Add files and more" className={`${ICON} ${OPEN} order-first`}>
          <SFPlus size={15} />
        </EditorMenuTrigger>
      </Hint>
      <EditorMenuContent
        finalFocus={finalFocus}
        anchor={anchor}
        side={side}
        sideOffset={4}
        className="max-h-[min(var(--available-height),378px)] w-(--anchor-width) text-[14px] leading-5"
      >
        {TOOLS.map((t) => (
          <EditorMenuItem key={t.id} icon={<t.icon size={18} />} description={t.description} onClick={() => pick(t)}>
            {t.label}
          </EditorMenuItem>
        ))}
        <SearchHint />
      </EditorMenuContent>
    </EditorMenu>
  );
}

/**
 * The model button: the effort, which reads "Thinking effort" while its panel is open. The panel,
 * just outside the box, its right edge on the button's, is the model's name over a three-stop slider; the name opens the
 * list of models in its place.
 */
function ModelPicker({
  effort,
  onEffortChange,
  side,
  finalFocus,
}: {
  effort: number;
  onEffortChange: (effort: number) => void;
  side: "top" | "bottom";
  finalFocus: () => HTMLElement | boolean;
}) {
  const container = usePortalContainer();
  const [open, onOpenChange] = useState(false);
  const [model, setModel] = useState("gpt-6.2");
  const [list, setList] = useState(false);
  const models = useRef<HTMLDivElement>(null);
  // The list opens on the current model, for the arrows to move from.
  useEffect(() => {
    if (list) models.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
  }, [list]);
  const change = (next: boolean) => {
    onOpenChange(next);
    if (!next) setList(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Hint label="Thinking effort" keys="⌃⇧M">
        <Popover.Trigger
          aria-label="Select ChatGPT model"
          className={`ml-auto inline-flex h-9 flex-none items-center gap-1.5 rounded-full pr-3 pl-4 @max-[400px]:hidden text-(--editor-muted) text-[16px] leading-[26px] ${RING} ${HOVER} ${OPEN}`}
        >
          {open ? "Thinking effort" : EFFORTS[effort]?.label}
          <span aria-hidden className="flex size-4 items-center justify-center">
            <SFChevronDown size={9} />
          </span>
        </Popover.Trigger>
      </Hint>
      <Popover.Portal container={container}>
        <Popover.Positioner side={side} align="end" sideOffset={8} collisionPadding={8} className="z-50">
          <Popover.Popup
            finalFocus={finalFocus}
            aria-label="Thinking effort"
            className="w-[254px] origin-(--transform-origin) rounded-2xl bg-(--chatgpt-panel-background) font-editor text-(--editor-foreground) shadow-(--chatgpt-panel-shadow) outline-none backdrop-blur-xl"
          >
            {list ? (
              <RadioGroup
                ref={models}
                aria-label="Model"
                value={model}
                onValueChange={(value) => {
                  setModel(value as string);
                  change(false);
                }}
                className="flex flex-col p-1 text-[14px] leading-5"
              >
                {MODELS.map((m) => (
                  <Radio.Root key={m.id} value={m.id} className={`flex min-h-9 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left ${RING} ${HOVER}`}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      {m.label}
                      {m.note && <span className="text-(--editor-muted) text-[13px] leading-[14px]">{m.note}</span>}
                    </span>
                    <Radio.Indicator className="flex size-4 items-center justify-center">
                      <SFCheckmark size={14} />
                    </Radio.Indicator>
                  </Radio.Root>
                ))}
              </RadioGroup>
            ) : (
              <div className="px-1 pt-[5px] pb-2">
                <div className="flex justify-center">
                  <button
                    type="button"
                    aria-label="Select model"
                    onClick={() => setList(true)}
                    className={`flex h-[35px] items-center gap-1 rounded-lg px-1 font-medium text-[16px] ${RING} ${HOVER}`}
                  >
                    {EFFORTS[effort]?.label}
                    <SFChevronRight aria-hidden size={9} className="text-(--editor-muted)" />
                  </button>
                </div>
                <Slider.Root
                  value={effort}
                  onValueChange={(value) => onEffortChange(value as number)}
                  min={0}
                  max={EFFORTS.length - 1}
                  step={1}
                  thumbAlignment="edge"
                  className="mt-1 px-1.5 py-0.5"
                >
                  <Slider.Control className="relative flex h-7 w-full touch-none items-center">
                    <Slider.Track className="relative h-6 w-full overflow-hidden rounded-xl bg-[light-dark(rgb(13_13_13/0.1),rgb(237_237_237/0.1))] shadow-[inset_0_0_0_0.5px_light-dark(rgb(0_0_0/0.1),transparent)]">
                      <Slider.Indicator className="bg-[#0285ff]" />
                      {EFFORTS.map((e, i) => (
                        <span
                          key={e.label}
                          aria-hidden
                          className={`absolute top-1/2 size-1 -translate-1/2 rounded-full ${i <= effort ? "bg-white/30" : "bg-[light-dark(rgb(143_143_143/0.5),rgb(175_175_175/0.5))]"}`}
                          style={{ left: `calc(14px + (100% - 28px) * ${i / (EFFORTS.length - 1)})` }}
                        />
                      ))}
                    </Slider.Track>
                    <Slider.Thumb
                      aria-label="Thinking effort"
                      getAriaValueText={(_, value) => `${EFFORTS[value]?.label}, ${value + 1} of ${EFFORTS.length}`}
                      className="size-7 rounded-full border-[0.5px] border-[light-dark(rgb(0_0_0/0.15),rgb(255_255_255/0.2))] bg-white shadow-[0_0_2px_rgb(0_0_0/0.1)] outline-none has-focus-visible:ring-2 has-focus-visible:ring-[#0285ff]"
                    />
                  </Slider.Control>
                </Slider.Root>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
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
  const button = `ml-1 inline-flex size-(--editor-send-size) flex-none items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground ${RING} focus-visible:ring-offset-1 disabled:opacity-50`;
  if (empty && !tool)
    return (
      <button type="button" aria-label="Start Voice" onMouseDown={(e) => e.preventDefault()} className={button}>
        <SFWaveform size={15} />
      </button>
    );
  return (
    <button type="button" aria-label="Send" disabled={empty} onMouseDown={(e) => e.preventDefault()} onClick={() => run(send(onSend))} className={button}>
      <SFArrowUp size={18} />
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
      className={`group/pill order-first inline-flex h-9 flex-none items-center gap-1 rounded-full pr-3 pl-3.5 text-(--editor-muted) ${RING} ${HOVER}`}
    >
      <span aria-hidden className="grid size-4 place-items-center">
        <tool.icon size={15} className="col-start-1 row-start-1 group-hover/pill:invisible" />
        <SFXmarkCircleFill size={15} className="invisible col-start-1 row-start-1 group-hover/pill:visible" />
      </span>
      {tool.pill ?? tool.label}
    </button>
  );
}
