"use client";

import { codeBlock } from "@editor-components/code-block";
import { composer, type SentMessage } from "@editor-components/composer";
import { Composer as ComposerPrimitive, useComposer } from "@editor-components/composer/react";
import { autocompletion } from "@editor-components/autocomplete";
import { keymap, Prec, union } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { markdownMarks } from "@editor-components/extensions/markdown-marks";
import { linkPopover } from "@editor-components/link-popover";
import { mentions } from "@editor-components/mentions";
import { Editor, useEditorState, useFocusChange } from "@editor-components/react";
import { type ComponentProps, type ReactNode, useState } from "react";
import { SFArrowUp } from "sf-symbols-lib/monochrome/SFArrowUp";
import { SFChevronDown } from "sf-symbols-lib/monochrome/SFChevronDown";
import { SFPencil } from "sf-symbols-lib/monochrome/SFPencil";
import { message, MessageComposer } from "@/components/message-composer";
import { blobUpload } from "@/components/sample-data";
import { StylePortal } from "@/components/ui/style-portal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ClaudeCompletions, claudeCompletions, claudeMentionChips, UploadingAddMenu } from "./claude-menus";
import { ClaudeTools, ModelChoiceProvider, ModelMenu, PermissionMenu } from "./claude-model-menu";
import { HOVER, ICON, MicrophoneGlyph, MUTED, TEXT, TIP, VoiceGlyph } from "./claude-ui";
import { EditorTooltip, EditorTooltipProvider } from "@/components/ui/editor-tooltip";
import "./claude-composer.css";

/**
 * Pasted text as Claude's chip: no icon, a shade lighter than the box, its first line and "Pasted ·
 * N lines"; Edit, a pencil, and × as dark circles over its top corner on hover.
 */
const CLAUDE_PASTED =
  "max-w-72 border-transparent pl-3.5 [--editor-attachment-background:light-dark(rgb(0_0_0/0.04),rgb(255_255_255/0.06))] [--editor-attachment-remove-background:light-dark(#fff,#262626)] [--editor-attachment-remove-foreground:var(--editor-foreground)]";
const CORNER =
  "absolute -top-1.5 right-5 flex size-5 items-center justify-center rounded-full bg-(--editor-attachment-remove-background) text-(--editor-attachment-remove-foreground) opacity-0 outline-none focus-visible:opacity-100 group-hover/attachment:opacity-100 group-focus/attachment:opacity-100 [@media(hover:none)]:opacity-100";
const pastedOrFile = (attachment: { pasted: boolean }) =>
  attachment.pasted ? (
    <MessageComposer.PastedAttachment
      icon={null}
      className={CLAUDE_PASTED}
      action={
        <ComposerPrimitive.AttachmentEdit className={CORNER}>
          <SFPencil size={10} />
        </ComposerPrimitive.AttachmentEdit>
      }
    />
  ) : (
    <MessageComposer.Attachment />
  );

const claudeMessage = () =>
  union(
    autocompletion({ sources: [claudeCompletions] }),
    Prec.high(mentions({ kinds: { ...mentions.defaultKinds, skill: { prefix: "/" } }, backspace: "select" })),
    claudeMentionChips,
    // `/` and `@` are the completion sources above; `:` is text. Claude's keys and blocks: Enter
    // sends, Shift+Enter is a new line; ⌘B and ⌘I do nothing, and ⌘K is the app's search; a long
    // paste is a file; lists, quotes and code, which ``` and a space (or ```lang and Shift+Enter) starts
    // with a line after it, in plain grey, as claude.ai doesn't colour code in its box (so no `codeHighlights`);
    // undo a word at a time; **bold** and *italic* show their asterisks while the caret is in them,
    // and `code` and ~~struck~~ drop their markers.
    composer({ attachments: true }),
    composer.pasteAsAttachment(),
    composer.sendOnEnter(),
    composer.newLineOnShiftEnter(),
    Prec.high(keymap.of({ "Mod-b": () => true, "Mod-i": () => true })),
    linkPopover.edit.keys([]),
    message({
      blocks: ["list", "quote", "code"],
      // Tab leaves the box, as on claude.ai.
      code: { fenceOn: "space", lineAfterFence: true, indentUnit: null },
      leaveCode: union(codeBlock.leaveOnClosingFence(), codeBlock.leaveOnArrowDown()),
      // A pasted table as tab-separated lines, as claude.ai takes one.
      tableText: "lines",
      history: { group: history.grouping.word },
    }),
    markdownMarks({ delimiters: { strong: "**", em: "*" }, show: "at-caret" }),
  );

function Voice() {
  return (
    <EditorTooltip label="Use voice mode" side="bottom" className={TIP}>
      <Button variant="ghost" size="icon" aria-label="Use voice mode" className={ICON}>
        <VoiceGlyph />
      </Button>
    </EditorTooltip>
  );
}

/** Voice beside Dictate once there is text, Send having taken its place at the end. */
function VoiceWhileTyping() {
  const { isEmpty } = useComposer();
  return isEmpty ? null : <Voice />;
}

/** Send, ↑ in both boxes as claude.ai draws it; Voice in its place while the box is empty. */
function Send() {
  return (
    <MessageComposer.Send idle={<Voice />}>
      <SFArrowUp size={14} />
    </MessageComposer.Send>
  );
}

function Dictate() {
  return (
    <EditorTooltip label="Dictate" side="bottom" className={TIP}>
      <Button variant="ghost" size="icon" aria-label="Dictate" className={ICON}>
        <MicrophoneGlyph />
      </Button>
    </EditorTooltip>
  );
}

function Microphone() {
  return (
    <EditorTooltip label="Microphone" side="top" className={TIP}>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Microphone"
        className={cn(ICON, "-ml-1.5 h-7 w-3.5 rounded-[8px]", MUTED, "hover:text-(--claude-muted) aria-expanded:text-(--claude-muted)")}
      >
        <SFChevronDown size={8} />
      </Button>
    </EditorTooltip>
  );
}

/** `ClaudeBox`'s props; the rest go to its `MessageComposer`. */
export interface ClaudeBoxProps extends Omit<ComponentProps<typeof MessageComposer>, "onSend" | "docked" | "children"> {
  placeholder?: string | undefined;
  /** Gets the message: its text, its document, and the files that went with it. */
  onSend: (message: SentMessage) => void;
  /** A reply is streaming in: the box shows Stop in Send's place, which calls `onStop`. */
  streaming?: boolean | undefined;
  onStop?: (() => void) | undefined;
  /** In a conversation the box is one line, its buttons beside the text; a new chat's has them under it. */
  docked?: boolean | undefined;
  /** More of the box's parts. */
  children?: ReactNode | undefined;
}

/** The box, its placeholder Claude's hint for skills while files wait in it and the text has focus. */
function HintingBox({ placeholder, ...props }: ComponentProps<typeof MessageComposer>) {
  const files = useEditorState((state) => composer.attachmentsOf(state).length > 0);
  const [focused, setFocused] = useState(false);
  useFocusChange(setFocused);
  return <MessageComposer placeholder={files && focused ? "Type / for skills" : placeholder} {...props} />;
}

/**
 * Claude's box alone, for a `.style-claude` of your own: + and the text, Dictate and Send, `/` for
 * commands and skills, `@` for artifacts. `ClaudeComposer` puts the model and mode with it.
 */
export function ClaudeBox({ placeholder = "How can I help you today?", onSend, docked, children, ...props }: ClaudeBoxProps) {
  const [extension] = useState(claudeMessage);
  const box = { placeholder, onSend, emoji: false, menuAnchor: "box" as const, upload: blobUpload, ...props };
  return (
    <Editor.Root extension={extension}>{docked ? <DockedBox box={box}>{children}</DockedBox> : <NewChatBox box={box}>{children}</NewChatBox>}</Editor.Root>
  );
}

type BoxProps = { box: ComponentProps<typeof MessageComposer>; children?: ReactNode | undefined };

/** A conversation's box: one line, + before the text and the buttons after it, until the text runs past a line. */
function DockedBox({ box, children }: BoxProps) {
  return (
    <HintingBox
      {...box}
      docked
      className={cn(
        "w-full flex-row items-end border-0 data-attachments:flex-wrap data-multiline:flex-wrap [--editor-composer-gap:0px] [--editor-send-disabled-background:transparent] [--editor-send-disabled-display:inline-flex]",
        box.className,
      )}
    >
      {/* Files above the line, on a row of their own while there are any. */}
      <MessageComposer.Attachments className="order-first mx-1.5 mb-1 basis-full">{pastedOrFile}</MessageComposer.Attachments>
      <MessageComposer.Start className={`flex-none ${TEXT}`}>
        <UploadingAddMenu />
      </MessageComposer.Start>
      {/* Multiline, the text takes a row of its own above + and the buttons, as Claude's does. */}
      <MessageComposer.Content className="py-[3.5px] pr-1.5 pl-2 group-data-multiline/composer:order-first group-data-multiline/composer:mb-2 group-data-multiline/composer:basis-full" />
      <MessageComposer.End className={`gap-2 group-data-multiline/composer:ml-auto ${TEXT}`}>
        <span className="flex items-center gap-2 @max-[400px]/claude-box:hidden">
          <VoiceWhileTyping />
          <Dictate />
          <Microphone />
        </span>
        <Send />
      </MessageComposer.End>
      <ClaudeCompletions />
      {children}
    </HintingBox>
  );
}

/** A new chat's box: the text over a row of +, the voice buttons and Send. */
function NewChatBox({ box, children }: BoxProps) {
  return (
    <HintingBox {...box} className={cn("min-h-[103px] w-full border-0", box.className)}>
      <MessageComposer.Attachments className="mx-1">{pastedOrFile}</MessageComposer.Attachments>
      <MessageComposer.Content className="pt-[3.3px]" />
      <MessageComposer.Footer>
        <MessageComposer.Start className={`gap-2 ${TEXT}`}>
          <UploadingAddMenu />
          {/* On a phone, Dictate goes to the + menu, and the model comes into the row from under the box. */}
          <span className="ml-auto flex items-center gap-2 @max-[400px]/claude-box:hidden">
            <VoiceWhileTyping />
            <Dictate />
            <Microphone />
          </span>
        </MessageComposer.Start>
        <MessageComposer.End className={`gap-1 ${TEXT}`}>
          <span className="hidden @max-[400px]/claude-box:contents">
            <ModelMenu />
          </span>
          <Send />
        </MessageComposer.End>
      </MessageComposer.Footer>
      <ClaudeCompletions />
      {children}
    </HintingBox>
  );
}

/** `ClaudeComposer`'s props: the box's, then the root's (its `className` and the rest). */
export interface ClaudeComposerProps
  extends Pick<ClaudeBoxProps, "placeholder" | "onSend" | "streaming" | "onStop" | "docked" | "children">,
    Omit<ComponentProps<"div">, "children"> {}

/**
 * Claude's message box, as a new chat (the model and permission mode under it, "Project" at its
 * start) or, `docked`, as a conversation's reply box (the note, model and mode under it). Each lays
 * out by its own width: on a phone, Dictate moves into + and the model into the box's row.
 */
export function ClaudeComposer({ placeholder, onSend, streaming, onStop, docked, children, ...props }: ClaudeComposerProps) {
  const box = { placeholder, onSend, streaming, onStop, children };
  if (docked)
    return (
      <Scope {...props}>
        <ClaudeBox docked {...box} />
        <ClaudeTools />
      </Scope>
    );
  return (
    <ModelChoiceProvider>
      <Scope {...props}>
        <ClaudeBox {...box} />
        <div className="flex items-center px-1.5 font-[435] text-[14px]">
          <span aria-hidden className={`flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 ${HOVER}`}>
            Project <SFChevronDown size={9} className={MUTED} />
          </span>
          <span className="ml-auto flex items-center gap-0.5">
            {/* On a phone the model is in the box's row. */}
            <span className="contents @max-[400px]/claude-box:hidden">
              <ModelMenu />
            </span>
            <PermissionMenu />
          </span>
        </div>
      </Scope>
    </ModelChoiceProvider>
  );
}

/** The look, and the width the box and the row under it lay out by. */
function Scope({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <StylePortal style="claude">
      <EditorTooltipProvider delay={300}>
        <div
          data-slot="claude-composer"
          data-style="claude"
          className={cn("style-claude @container/claude-box flex w-full flex-col gap-2 [--editor-tooltip-offset:4px]", className)}
          {...props}
        >
          {children}
        </div>
      </EditorTooltipProvider>
    </StylePortal>
  );
}
