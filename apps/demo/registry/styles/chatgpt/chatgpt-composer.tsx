// chatgpt's copy of registry/blocks/chatgpt-composer/chatgpt-composer.tsx, written by `npm run build:styles` from it and registry/styles/chatgpt.ts: edit those.
import { composer, type SentMessage } from "@editor-components/composer";
import { Composer as ComposerPrimitive } from "@editor-components/composer/react";
import { codeBlock } from "@editor-components/code-block";
import { cssVariablesTheme, codeHighlights } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { indent, keymap, Prec } from "@editor-components/core";
import { linkPopover } from "@editor-components/link-popover";
import { mentions } from "@editor-components/mentions";
import { Editor, keepFocus, useEditorView } from "@editor-components/react";
import { table } from "@editor-components/table/react";
import type { Command as PMCommand } from "prosemirror-state";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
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
} from "@/registry/styles/chatgpt/editor-menu";
import { guessLanguage } from "@/components/guess-language";
import { message, MessageComposer, useFilePicker } from "@/registry/styles/chatgpt/message-composer";
import { blobUpload } from "@/registry/styles/chatgpt/sample-data";
import { StylePortal } from "@/components/ui/color-palette";
import {
  chatgptMentionChips,
  ChatGPTMenus,
  pasteLinkAsChip,
  type Command,
  chatGPTMenus,
  efforts,
  insertApp,
  SearchHint,
  tools,
  type Tool,
} from "@/registry/styles/chatgpt/chatgpt-menus";
import { ModelPicker } from "@/registry/styles/chatgpt/chatgpt-model-menu";
import { EditorTooltip, EditorTooltipProvider } from "@/registry/styles/chatgpt/editor-tooltip";
import { BubbleToolbar } from "@/registry/styles/chatgpt/formatting-toolbar";
import { openLink } from "@/registry/styles/chatgpt/link-popover";
import { BUTTON, HOVER, OPEN, RING } from "@/registry/styles/chatgpt/chatgpt-ui";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";
import "@/registry/blocks/chatgpt-composer/chatgpt.css";
import { useMergedDOMRefs } from "@handlewithcare/react-prosemirror";

/**
 * `+` and the mic: 36px circles, their glyphs in the text's color, as bright as the app's heavier
 * ones: the muted grey on SF's thinner strokes reads dimmer.
 */
const ICON = `${BUTTON} inline-flex size-9 flex-none items-center justify-center rounded-full cn-chatgpt-composer-icon ${RING}`;
/** Send and voice: a filled circle, which doesn't shrink as it's pressed. */
const SEND = `cn-chatgpt-composer-send ms-1 active:scale-100 ${RING} focus-visible:ring-offset-1 disabled:opacity-50`;
export interface ChatGPTComposerProps extends Omit<ComponentProps<"div">, "children" | "onSend"> {
  /** The empty box's text. Default "Ask ChatGPT". */
  placeholder?: string | undefined;
  /** Gets the message: its text, its document, and the files that went with it. */
  onSend: (message: SentMessage) => void;
  /** A reply is streaming in: the box shows Stop in Send's place, which calls `onStop`. */
  streaming?: boolean | undefined;
  /** Called by Stop: stop the reply. */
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
    return [
      Prec.highest(keymap.of({ Backspace: dropTool })),
      chatGPTMenus({
        onTool: setTool,
        onCommand: (command) => latest.current.run(command),
        effort: () => latest.current.effort,
        onEffort: setEffort,
      }),
      chatgptMentionChips,
      // Before the long-paste and link handlers: a lone web address is a chip, not a file or a link.
      Prec.high(pasteLinkAsChip()),
      // ChatGPT's keys and blocks: Enter sends, Shift+Enter is a new line, ↑ in an empty box brings
      // back the last message; ⌘E does nothing, and ⌘K is the app's search; a long paste is a file;
      // lists, quotes, code (Tab a tab at the line's start, a closing ``` out) and headings, and tables
      // pasted in. A paste goes to the tray at about 10,000 characters: 9,150 stayed text there, 12,200 didn't.
      composer({ attachments: true }),
      composer.pasteAsAttachment({ minLength: 10000 }),
      Prec.high(indent.handler.of(codeBlock.indentLines("\t"))),
      composer.sendOnEnter(),
      composer.newLineOnShiftEnter(),
      composer.recallOnArrows(),
      Prec.high(keymap.of({ "Mod-e": () => true })),
      linkPopover.edit.keys([]),
      table({ resizable: false, stickyHeader: false }),
      message({
        mentions: { selectable: false, kinds: { ...mentions.defaultKinds, app: { prefix: "" } } },
        blocks: ["list", "quote", "code", "heading"],
        code: { indentUnit: "\t", pasteFromEditor: "lines" },
        leaveCode: [codeBlock.exitOnClosingFence(), codeBlock.exitOnArrowDown()],
      }),
      // A fence names no language here: the code is highlighted as what it looks like.
      codeHighlights({ highlighter: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme, guessLanguage }),
    ];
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
  className,
  ref,
  ...props
}: ChatGPTComposerProps) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const boxRef = useMergedDOMRefs(setBox ?? null, ref ?? null);
  const { extension, tool, setTool, effort, setEffort } = useChatGPTMessage();

  return (
    <StylePortal look="chatgpt">
      {/* Hints under their buttons after 170ms, the next at once. */}
      <EditorTooltipProvider side="bottom" delay={170}>
        <div ref={boxRef} data-slot="chatgpt-composer" data-style="chatgpt" className={cn("style-chatgpt @container w-full", className)} {...props}>
          <Editor.Root extensions={extension}>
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
              {/* Files above the row, as ChatGPT's: a row of their own, 12px in from the box's corner, the text 25px under it. */}
              <MessageComposer.Attachments className="order-first mx-0 mt-0 mb-[14px] basis-full">
                {(attachment) => (attachment.pasted ? <ChatGPTPasted /> : <MessageComposer.Attachment />)}
              </MessageComposer.Attachments>
              <MessageComposer.Start className="contents">
                <PlusMenu anchor={box} side={menuSide} onTool={setTool} effort={effort} onEffortChange={setEffort} />
                {tool && <ToolPill tool={tool} onRemove={() => setTool(null)} />}
              </MessageComposer.Start>
              <MessageComposer.Content className={`mx-1 min-w-0 py-[5px] ${TWO_ROWS}`} />
              <MessageComposer.End className="contents">
                <ModelPicker effort={effort} onEffortChange={setEffort} side={menuSide} />
                <EditorTooltip label="Dictate" keys={["⌃", "⇧", "D"]} side="bottom" className="chatgpt-hint">
                  <Button variant="ghost" size="icon" aria-label="Dictate" onMouseDown={keepFocus()} className={ICON}>
                    <SFMicrophone size={18} />
                  </Button>
                </EditorTooltip>
                <MessageComposer.Send
                  className={SEND}
                  idle={
                    // While the box is empty, a send that's off; or voice, where asked, unless a tool is on.
                    tool || !voiceWhenEmpty ? undefined : <StartVoice />
                  }
                >
                  <SFArrowUp size={18} />
                </MessageComposer.Send>
              </MessageComposer.End>
              {/* ⤢ at the top corner once the text runs past a line, as ChatGPT's: its arrows ↗↙. */}
              <MessageComposer.Expand className="absolute top-2.5 end-2.5 hidden size-8 group-data-multiline/composer:flex [&_svg]:-scale-x-100" />
              <ChatGPTMenus anchor={box} side={menuSide} />
              {/* Selected text's toolbar, centred over it once it rests: Aa, then B I U S, then link and code. */}
              <BubbleToolbar placement="above" settle={240} items={TOOLBAR} onLink={openLink} />
              {children}
            </MessageComposer>
          </Editor.Root>
        </div>
      </EditorTooltipProvider>
    </StylePortal>
  );
}

const TOOLBAR = [["text-style"], ["strong", "em", "underline", "strike"], ["link", "code"]];

// Multiline, or under files (after their row), the text takes a row of its own, two lines tall at least, and the buttons wrap under it.
// Multiline, it scrolls to 18px from the box's edge, its scrollbar there, its text 40px further in, clear of ⤢ in the corner.
const TWO_ROWS =
  "group-data-multiline/composer:order-first group-data-multiline/composer:ms-[10px] group-data-multiline/composer:me-[10px] group-data-multiline/composer:pe-10 group-data-multiline/composer:mt-[7px] group-data-multiline/composer:mb-4 group-data-multiline/composer:basis-full group-data-multiline/composer:py-0 " +
  "cn-chatgpt-composer-two-rows group-data-attachments/composer:order-[-1] group-data-attachments/composer:mx-[10px] group-data-attachments/composer:mb-4 group-data-attachments/composer:basis-full group-data-attachments/composer:py-0 group-data-attachments/composer:**:data-[slot=editor-content]:min-h-lh";

/** Start Voice, in Send's place while the box is empty: a filled circle. */
function StartVoice() {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Start Voice"
      onMouseDown={keepFocus()}
      className={`${BUTTON} ${SEND} rounded-full bg-primary dark:bg-blue-500/74 text-white hover:text-white hover:bg-muted/67.5 aria-expanded:bg-muted/67.5 active:[&:not([aria-haspopup])]:[translate:none] cn-chatgpt-composer`}
    >
      <SFWaveform size={15} />
    </Button>
  );
}

/**
 * Pasted text as ChatGPT's chip: a black tile, its first line, and "Show in text field ›", which puts
 * it back, under it; a grey × inside the corner. 224 × 60, 14px corners, #303030 in dark, as measured.
 */
function ChatGPTPasted() {
  return (
    <MessageComposer.PastedAttachment
      className="cn-chatgpt-pasted max-w-56 pe-8"
      icon={
        <span aria-hidden className="flex size-10 flex-none items-center justify-center rounded-[10px] bg-black text-white">
          <SFTextAlignleft size={14} />
        </span>
      }
      meta={
        <ComposerPrimitive.AttachmentEdit className="cn-chatgpt-composer-attachment-edit flex items-center gap-1 rounded-sm text-[14px] text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground">
          Show in text field <EditorIcons.chevronRight aria-hidden className="size-[8px]" />
        </ComposerPrimitive.AttachmentEdit>
      }
      action={null}
    />
  );
}

/**
 * `+`: everything `@` offers, as wide as the box. An app goes in at the caret. On a phone, where the
 * model button has left the row, the thinking efforts come first.
 */
function PlusMenu({
  anchor,
  side,
  onTool,
  effort,
  onEffortChange,
}: {
  anchor: Element | null;
  side: "top" | "bottom";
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
    // The text keeps the caret when it closes, Escape too, as in the app: not the button that opened it.
    <EditorMenu escapeTo="text">
      <EditorTooltip label="Add files and more" keys={["@"]} side="bottom" className="chatgpt-hint">
        <EditorMenuTrigger render={<Button variant="ghost" size="icon" />} aria-label="Add files and more" className={`${ICON} ${OPEN}`}>
          <SFPlus size={15} />
        </EditorMenuTrigger>
      </EditorTooltip>
      <EditorMenuContent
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
              <EditorMenuRadioItem key={e.label} value={i} description={e.description}>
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

/** A tool that's on: its icon and name, which turn into a remove button under the pointer. */
function ToolPill({ tool, onRemove }: { tool: Tool; onRemove: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Remove ${tool.pill ?? tool.label}`}
      onMouseDown={keepFocus()}
      onClick={onRemove}
      className={`cn-chatgpt-composer-tool-pill group/pill inline-flex h-9 flex-none items-center gap-1 rounded-full pe-3 ps-3.5 text-muted-foreground ${RING} ${HOVER}`}
    >
      <span aria-hidden className="grid size-4 place-items-center">
        <tool.icon size={15} className="col-start-1 row-start-1 group-hover/pill:invisible" />
        <SFXmarkCircleFill size={15} className="invisible col-start-1 row-start-1 group-hover/pill:visible" />
      </span>
      {tool.pill ?? tool.label}
    </button>
  );
}
