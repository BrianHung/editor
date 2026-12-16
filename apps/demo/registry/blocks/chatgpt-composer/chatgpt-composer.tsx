import { Popover } from "@base-ui/react/popover";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Slider } from "@base-ui/react/slider";
import { Tooltip } from "@base-ui/react/tooltip";
import { defineComposer, definePasteAsAttachment, newLineOnShiftEnter, recallOnArrows, type SentMessage, sendOnEnter } from "@editor-components/composer";
import { Composer as ComposerPrimitive } from "@editor-components/composer/react";
import { indentCodeLines, leaveCodeOnArrowDown, leaveCodeOnClosingFence } from "@editor-components/code-block";
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { Priority, defineKeymap, indent, union, withPriority } from "@editor-components/core";
import { editLink } from "@editor-components/link-popover";
import { defaultMentionKinds } from "@editor-components/mentions";
import { defineNodeComponents, Editor, keepFocus, useEditorView, usePortalContainer } from "@editor-components/react";
import { defineTable } from "@editor-components/table";
import type { Command as PMCommand } from "prosemirror-state";
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFCheckmark } from "sf-symbols-lib/monochrome/SFCheckmark";
import { SFChevronRight } from "sf-symbols-lib/monochrome/SFChevronRight";
import { SFTextAlignleft } from "sf-symbols-lib/monochrome/SFTextAlignleft";
import { SFMicrophone } from "sf-symbols-lib/monochrome/SFMicrophone";
import { SFPlus } from "sf-symbols-lib/monochrome/SFPlus";
import { SFWaveform } from "sf-symbols-lib/monochrome/SFWaveform";
import { SFXmarkCircleFill } from "sf-symbols-lib/monochrome/SFXmarkCircleFill";
import {
  EditorMenu,
  EditorMenuContent,
  EditorMenuGroup,
  EditorMenuItem,
  EditorMenuLabel,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
} from "@/components/ui/editor-menu";
import { guessLanguage } from "@/components/guess-language";
import { defineMessage, MessageComposer, useFilePicker } from "@/components/message-composer";
import { blobUpload } from "@/components/sample-data";
import { StylePortal } from "@/components/ui/style-portal";
import { ChatGPTMention, ChatGPTMenus, type Command, defineChatGPTMenus, efforts, insertApp, SearchHint, tools, type Tool } from "./chatgpt-menus";
import "./chatgpt-composer.css";

const HOVER = "hover:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";
const RING = "outline-none focus-visible:ring-2 focus-visible:ring-[#0285ff]";
/**
 * `+` and the mic: 36px circles, their glyphs in the text's color, as bright as the app's heavier
 * ones: the muted grey on SF's thinner strokes reads dimmer.
 */
const ICON = `inline-flex size-9 flex-none items-center justify-center rounded-full text-(--editor-foreground) ${RING} ${HOVER}`;
/** Send and voice: a filled circle, which doesn't shrink as it's pressed. */
const SEND = `ml-1 size-(--editor-send-size) active:scale-100 ${RING} focus-visible:ring-offset-1 disabled:opacity-50`;
const OPEN = "data-popup-open:bg-[light-dark(rgb(0_0_0/0.05),rgb(255_255_255/0.1))]";

const MODELS = [
  { id: "gpt-6.2", label: "GPT-6.2" },
  { id: "gpt-6", label: "GPT-6" },
  { id: "gpt-5.6", label: "GPT-5.6", note: "Leaving on December 23" },
];

export interface ChatGPTComposerProps {
  /** Default "Ask ChatGPT". */
  placeholder?: string | undefined;
  /** Gets the message: its text, its document, and the files that went with it. */
  onSend: (message: SentMessage) => void;
  /** A reply is streaming in: the box shows Stop in Send's place, which calls `onStop`. */
  streaming?: boolean | undefined;
  onStop?: (() => void) | undefined;
  /** Where the menus open: over the box (a conversation's, at the bottom) or under it (a new chat's). Default "top". */
  menuSide?: "top" | "bottom" | undefined;
  /** Start Voice in Send's place while the box is empty and no tool is on, as some of ChatGPT's accounts have. Default false. */
  voiceWhenEmpty?: boolean | undefined;
  /** More of the box's parts. */
  children?: ReactNode | undefined;
}

/**
 * The box's extension, made once, and the tool and effort its menus and keys set: a tool picked in
 * `@`, `+` or `/` becomes a pill, Backspace in the empty box takes it off.
 */
function useChatGPTMessage() {
  const [tool, setTool] = useState<Tool | null>(null);
  const [effort, setEffort] = useState(1);
  const run = (command: Command) => {
    if (command.tool) setTool(command.tool);
  };
  // The menus and keys are made once; they read the latest of these.
  const latest = useRef({ tool, run, effort });
  useEffect(() => {
    latest.current = { tool, run, effort };
  });
  const [extension] = useState(() => {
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
      }),
      withPriority(defineNodeComponents({ mention: ChatGPTMention }), Priority.high),
      // ChatGPT's keys and blocks: Enter sends, Shift+Enter is a new line, ↑ in an empty box brings
      // back the last message; ⌘E does nothing, and ⌘K is the app's search; a long paste is a file;
      // lists, quotes, code (Tab a tab at the line's start, a closing ``` out) and headings, and tables
      // pasted in. A paste goes to the tray at about 10,000 characters: 9,150 stayed text there, 12,200 didn't.
      defineComposer({ attachments: true }),
      definePasteAsAttachment({ minLength: 10000 }),
      withPriority(indent.handler(indentCodeLines("\t")), Priority.high),
      sendOnEnter(),
      newLineOnShiftEnter(),
      recallOnArrows(),
      withPriority(defineKeymap({ "Mod-e": () => true }), Priority.high),
      editLink.bind([]),
      defineTable({ resizable: false, stickyHeader: false }),
      defineMessage({
        mentions: { selectable: false, kinds: { ...defaultMentionKinds, app: { prefix: "" } } },
        blocks: ["list", "quote", "code", "heading"],
        code: { indentUnit: "\t", pasteFromEditor: "lines" },
        leaveCode: union(leaveCodeOnClosingFence(), leaveCodeOnArrowDown()),
      }),
      // A fence names no language here: the code is highlighted as what it looks like.
      defineCodeHighlights({ highlights: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme, guessLanguage }),
    );
  });
  return { extension, tool, setTool, effort, setEffort };
}

/**
 * ChatGPT's box: one line, `+` and the text and the model, mic and send in a row, until the text
 * runs past a line (`data-multiline`); then the text gets the top row to itself, and keeps it until
 * the box is emptied. `@` and `+` offer tools and apps, `/` commands, each as wide as the box. In a
 * box as narrow as a phone's the model button leaves the row, so the text has room, and its efforts
 * are in the `+` menu: CSS, by the box's width and the window's, not a check in script. Empty, it
 * shows Send, off, as ChatGPT's temporary chat does; `voiceWhenEmpty` shows Start Voice there instead.
 */
export function ChatGPTComposer({
  placeholder = "Ask ChatGPT",
  onSend,
  streaming,
  onStop,
  menuSide = "top",
  voiceWhenEmpty = false,
  children,
}: ChatGPTComposerProps) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const { extension, tool, setTool, effort, setEffort } = useChatGPTMessage();

  // The text keeps the caret when a menu closes, as it does in the app, not the button that opened it.
  const backToText = () => box?.querySelector<HTMLElement>("[data-slot=editor-content]") ?? true;
  // Multiline, or under files (after their row), the text takes a row of its own and the buttons wrap under it.
  // Multiline, it scrolls to 18px from the box's edge, its scrollbar there, its text 40px further in, clear of ⤢ in the corner.
  const twoRows =
    "group-data-multiline/composer:order-first group-data-multiline/composer:ml-[10px] group-data-multiline/composer:mr-[10px] group-data-multiline/composer:pr-10 group-data-multiline/composer:mt-[7px] group-data-multiline/composer:mb-4 group-data-multiline/composer:basis-full group-data-multiline/composer:py-0 " +
    "group-data-attachments/composer:order-[-1] group-data-attachments/composer:mx-[10px] group-data-attachments/composer:mb-4 group-data-attachments/composer:basis-full group-data-attachments/composer:py-0";

  return (
    <StylePortal style="chatgpt">
      <Tooltip.Provider>
        <div ref={setBox} data-style="chatgpt" className="style-chatgpt @container w-full">
          <Editor.Root extension={extension}>
            <MessageComposer
              placeholder={placeholder}
              onSend={onSend}
              streaming={streaming}
              onStop={onStop}
              emoji={false}
              menuSide={menuSide}
              upload={blobUpload}
              className="relative flex-row flex-wrap items-center border-0"
            >
              {/* Files above the row, as ChatGPT's: a row of their own. */}
              <MessageComposer.Attachments className="order-first mx-[10px] mt-[7px] mb-1 basis-full">
                {(attachment) => (attachment.pasted ? <ChatGPTPasted /> : <MessageComposer.Attachment />)}
              </MessageComposer.Attachments>
              <MessageComposer.Start className="contents">
                <PlusMenu anchor={box} side={menuSide} finalFocus={backToText} onTool={setTool} effort={effort} onEffortChange={setEffort} />
                {tool && <ToolPill tool={tool} onRemove={() => setTool(null)} />}
              </MessageComposer.Start>
              <MessageComposer.Content className={`mx-1 min-w-0 py-[5px] ${twoRows}`} />
              <MessageComposer.End className="contents">
                <ModelPicker effort={effort} onEffortChange={setEffort} side={menuSide} finalFocus={backToText} />
                <Hint label="Dictate" keys="⌃⇧D">
                  <button type="button" aria-label="Dictate" onMouseDown={keepFocus()} className={ICON}>
                    <SFMicrophone size={18} />
                  </button>
                </Hint>
                <MessageComposer.Send
                  className={SEND}
                  idle={
                    // While the box is empty, a send that's off; or voice, where asked, unless a tool is on.
                    tool || !voiceWhenEmpty ? undefined : (
                      <button type="button" aria-label="Start Voice" onMouseDown={keepFocus()} className={SEND}>
                        <SFWaveform size={15} />
                      </button>
                    )
                  }
                >
                  <SFArrowUp size={18} />
                </MessageComposer.Send>
              </MessageComposer.End>
              {/* ⤢ at the top corner once the text runs past a line, as ChatGPT's: its arrows ↗↙. */}
              <MessageComposer.Expand className="absolute top-2.5 right-2.5 hidden size-8 group-data-multiline/composer:flex [&_svg]:-scale-x-100" />
              <ChatGPTMenus anchor={box} side={menuSide} />
              {children}
            </MessageComposer>
          </Editor.Root>
        </div>
      </Tooltip.Provider>
    </StylePortal>
  );
}

/**
 * Pasted text as ChatGPT's chip: a black tile, its first line, and "Show in text field ›", which puts
 * it back, under it; a grey × inside the corner.
 */
function ChatGPTPasted() {
  return (
    <MessageComposer.PastedAttachment
      className="max-w-56 pr-8 [--editor-attachment-remove-background:light-dark(#5d5d5d,#afafaf)] [--editor-attachment-remove-foreground:light-dark(#fff,#000)] [--editor-attachment-remove-inset:0.375rem]"
      icon={
        <span aria-hidden className="flex size-10 flex-none items-center justify-center rounded-[10px] bg-black text-white">
          <SFTextAlignleft size={14} />
        </span>
      }
      meta={
        <ComposerPrimitive.AttachmentEdit className="flex items-center gap-1 rounded-sm text-[14px] text-(--editor-muted) underline underline-offset-2 outline-none hover:text-(--editor-foreground)">
          Show in text field <SFChevronRight aria-hidden size={8} />
        </ComposerPrimitive.AttachmentEdit>
      }
      action={null}
    />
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

/**
 * `+`: everything `@` offers, as wide as the box. An app goes in at the caret. On a phone, where the
 * model button has left the row, the thinking efforts come first.
 */
function PlusMenu({
  anchor,
  side,
  finalFocus,
  onTool,
  effort,
  onEffortChange,
}: {
  anchor: Element | null;
  side: "top" | "bottom";
  finalFocus: () => HTMLElement | boolean;
  onTool: (tool: Tool) => void;
  effort: number;
  onEffortChange: (effort: number) => void;
}) {
  const view = useEditorView();
  const [pickFiles, picker] = useFilePicker();
  const pick = (picked: Tool) => {
    if (picked.kind === "tool") onTool(picked);
    else if (picked.kind === "app" && view) insertApp(picked, view);
    else if (picked.id === "files") pickFiles();
  };
  return (
    <EditorMenu>
      <Hint label="Add files and more" keys="@">
        <EditorMenuTrigger aria-label="Add files and more" className={`${ICON} ${OPEN}`}>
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
        {/* A media query, not the box's container one: the menu is in a portal, outside the box. */}
        <EditorMenuGroup className="sm:hidden">
          <EditorMenuLabel>Thinking effort</EditorMenuLabel>
          <EditorMenuRadioGroup value={effort} onValueChange={(value) => onEffortChange(Number(value))}>
            {efforts.map((e, i) => (
              // A pick closes the menu, as every other row of + does; left open, a tap on + raced
              // Base UI's outside press against the trigger's own toggle and could leave it either way.
              <EditorMenuRadioItem key={e.label} value={i} description={e.description} closeOnClick>
                {e.label}
              </EditorMenuRadioItem>
            ))}
          </EditorMenuRadioGroup>
          <EditorMenuSeparator />
        </EditorMenuGroup>
        {tools.map((t) => (
          <EditorMenuItem key={t.id} icon={<t.icon size={18} />} description={t.description} onClick={() => pick(t)}>
            {t.label}
          </EditorMenuItem>
        ))}
        <SearchHint />
      </EditorMenuContent>
      {picker}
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
  const change = (next: boolean) => {
    onOpenChange(next);
    if (!next) setList(false);
  };
  return (
    <Popover.Root open={open} onOpenChange={change}>
      <Hint label="Thinking effort" keys="⌃⇧M">
        <Popover.Trigger
          aria-label="Select ChatGPT model"
          className={`ml-auto inline-flex h-9 flex-none items-center gap-1.5 rounded-full px-3 @max-[400px]:hidden text-(--chatgpt-model-foreground) text-[16px] leading-[26px] ${RING} ${HOVER} ${OPEN}`}
        >
          {open ? "Thinking effort" : efforts[effort]?.label}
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
              <ModelList
                model={model}
                onModelChange={(next) => {
                  setModel(next);
                  change(false);
                }}
              />
            ) : (
              <EffortSlider effort={effort} onEffortChange={onEffortChange} onOpenList={() => setList(true)} />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** The models, the current one checked; the list opens on it, for the arrows to move from. */
function ModelList({ model, onModelChange }: { model: string; onModelChange: (model: string) => void }) {
  const models = useRef<HTMLDivElement>(null);
  useEffect(() => {
    models.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
  }, []);
  return (
    <RadioGroup
      ref={models}
      aria-label="Model"
      value={model}
      onValueChange={(value) => onModelChange(String(value))}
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
  );
}

/** The effort's name, which opens the models, over a three-stop slider. */
function EffortSlider({ effort, onEffortChange, onOpenList }: { effort: number; onEffortChange: (effort: number) => void; onOpenList: () => void }) {
  return (
    <div className="px-1 pt-[5px] pb-2">
      <div className="flex justify-center">
        <button
          type="button"
          aria-label="Select model"
          onClick={onOpenList}
          className={`flex h-[35px] items-center gap-1 rounded-lg px-1 font-medium text-[16px] ${RING} ${HOVER}`}
        >
          {efforts[effort]?.label}
          <SFChevronRight aria-hidden size={9} className="text-(--editor-muted)" />
        </button>
      </div>
      <Slider.Root
        value={effort}
        onValueChange={(value) => onEffortChange(Number(value))}
        min={0}
        max={efforts.length - 1}
        step={1}
        thumbAlignment="edge"
        className="mt-1 px-1.5 py-0.5"
      >
        <Slider.Control className="relative flex h-7 w-full touch-none items-center">
          <Slider.Track className="relative h-6 w-full overflow-hidden rounded-xl bg-[light-dark(rgb(13_13_13/0.1),rgb(237_237_237/0.1))] shadow-[inset_0_0_0_0.5px_light-dark(rgb(0_0_0/0.1),transparent)]">
            <Slider.Indicator className="bg-[#0285ff]" />
            {efforts.map((e, i) => (
              <span
                key={e.label}
                aria-hidden
                className={`absolute top-1/2 size-1 -translate-1/2 rounded-full ${i <= effort ? "bg-white/30" : "bg-[light-dark(rgb(143_143_143/0.5),rgb(175_175_175/0.5))]"}`}
                style={{ left: `calc(14px + (100% - 28px) * ${i / (efforts.length - 1)})` }}
              />
            ))}
          </Slider.Track>
          <Slider.Thumb
            aria-label="Thinking effort"
            getAriaValueText={(_, value) => `${efforts[value]?.label}, ${value + 1} of ${efforts.length}`}
            className="size-7 rounded-full border-[0.5px] border-[light-dark(rgb(0_0_0/0.15),rgb(255_255_255/0.2))] bg-white shadow-[0_0_2px_rgb(0_0_0/0.1)] outline-none has-focus-visible:ring-2 has-focus-visible:ring-[#0285ff]"
          />
        </Slider.Control>
      </Slider.Root>
    </div>
  );
}

/** A tool that's on: its icon and name, which turn into a remove button under the pointer. */
function ToolPill({ tool, onRemove }: { tool: Tool; onRemove: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Remove ${tool.pill ?? tool.label}`}
      onMouseDown={keepFocus()}
      onClick={onRemove}
      className={`group/pill inline-flex h-9 flex-none items-center gap-1 rounded-full pr-3 pl-3.5 text-(--editor-muted) ${RING} ${HOVER}`}
    >
      <span aria-hidden className="grid size-4 place-items-center">
        <tool.icon size={15} className="col-start-1 row-start-1 group-hover/pill:invisible" />
        <SFXmarkCircleFill size={15} className="invisible col-start-1 row-start-1 group-hover/pill:visible" />
      </span>
      {tool.pill ?? tool.label}
    </button>
  );
}
