"use client";

import { type CompletionSource, completionSource } from "@editor-components/autocomplete";
import { codeBlock } from "@editor-components/code-block";
import { codeHighlights, cssVariablesTheme } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { bold } from "@editor-components/extensions/bold";
import { code } from "@editor-components/extensions/code";
import { italic } from "@editor-components/extensions/italic";
import { history } from "@editor-components/extensions/history";
import { markdownMarks } from "@editor-components/extensions/markdown-marks";
import { linkPopover } from "@editor-components/link-popover";
import { mentions } from "@editor-components/mentions";
import { Editor, useExtension } from "@editor-components/react";
import type { EditorView } from "prosemirror-view";
import { useEffect, useMemo, useRef, useState } from "react";
import { guessLanguage } from "@/components/guess-language";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions, useFilePicker } from "@/components/message-composer";
import { blobUpload } from "@/components/sample-data";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import type { MenuCompletion } from "@/components/ui/autocomplete-row";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import {
  EditorMenu,
  EditorMenuCheckboxItem,
  EditorMenuContent,
  EditorMenuItem,
  EditorMenuRadioGroup,
  EditorMenuRadioItem,
  EditorMenuSeparator,
  EditorMenuTrigger,
} from "@/components/ui/editor-menu";

const TEXT: MessageOptions = {
  blocks: ["list", "quote", "code", "heading"],
  // ``` and a space (or ```lang and Shift+Enter) start a code block with a line after it.
  code: { fenceOn: "space", lineAfterFence: true },
  // A closing ``` or ↓ at the end leaves it.
  leaveCode: union(codeBlock.exitOnClosingFence(), codeBlock.exitOnArrowDown()),
  // One ⌘Z takes back a word.
  history: { split: history.split.word },
  // A skill in the text is a mention, written `/name`.
  mentions: { kinds: { ...mentions.defaultKinds, skill: { prefix: "/" } } },
};
const VIEW = messageView(TEXT);

const REPLY = "Rename the branch you are on with `git branch -m`:\n\n```\ngit branch -m new-name\n```\n\nThen push it and set its upstream.";

/** The conversation: what you sent, and a reply that streams in a few characters at a time until it ends or is stopped. */
function useConversation() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  const [reply, setReply] = useState("");
  const [streaming, setStreaming] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  // No reply streams on after the page is left.
  useEffect(() => () => clearInterval(timer.current), []);
  const stop = () => {
    clearInterval(timer.current);
    setStreaming(false);
  };
  const send = (message: SentMessage) => {
    setSent((all) => [...all, message]);
    setReply("");
    setStreaming(true);
    let length = 0;
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      length += 4;
      setReply(REPLY.slice(0, length));
      if (length >= REPLY.length) stop();
    }, 40);
  };
  return { sent, reply, streaming, send, stop };
}

interface Command extends MenuCompletion {
  skill?: boolean | undefined;
}

const ICON = "size-(--editor-icon-size)";
const COMMANDS: Command[] = [
  { label: "research", detail: "Search the web and cite sources", icon: <EditorIcons.search className={ICON} /> },
  { label: "image", detail: "Make an image", icon: <EditorIcons.image className={ICON} /> },
  ...["docx", "pdf", "pptx", "xlsx"].map((name) => ({
    label: name,
    detail: `Use the ${name} skill`,
    icon: <EditorIcons.file className={ICON} />,
    skill: true,
  })),
];
const TOOLS = COMMANDS.filter((command) => !command.skill);

/** `/` at a line's start or after a space: commands and skills. A skill goes in as a mention; a command takes the query out and turns on. */
const slashCommands =
  (onCommand: (command: Command) => void): CompletionSource<Command> =>
  (context) => {
    const at = context.trigger("/");
    if (!at) return null;
    const options = COMMANDS.map((command) => ({
      ...command,
      apply: (view: EditorView, _: unknown, from: number, to: number) => {
        if (command.skill) mentions.insert({ id: command.label, kind: "skill", label: command.label }, { from, to })(view.state, view.dispatch);
        else {
          view.dispatch(view.state.tr.delete(from, to));
          onCommand(command);
        }
      },
    }));
    return { from: at.from, queryFrom: at.queryFrom, options, validFor: /^[\w-]*$/, placeholder: "Type to filter" };
  };

/** The `/` menu. It adds its source to the editor while it is mounted, so a pick can call back into your component. */
function CommandMenu({ onCommand }: { onCommand: (command: Command) => void }) {
  useExtension(useMemo(() => completionSource.of(slashCommands(onCommand)), [onCommand]));
  return <AutocompleteMenu trigger="/" aria-label="Commands" />;
}

/** A command that's on, before the buttons: a click turns it off. */
function ToolPill({ tool, onRemove }: { tool: Command; onRemove: () => void }) {
  return (
    <Button variant="ghost" aria-label={`Remove ${tool.label}`} onClick={onRemove} className="h-8 rounded-md px-2.5 text-muted-foreground">
      {tool.label}
    </Button>
  );
}

/** +: files from your computer, then the commands that turn on. */
function AddMenu({ onCommand }: { onCommand: (command: Command) => void }) {
  const [pickFiles, picker] = useFilePicker();
  return (
    <EditorMenu>
      <EditorMenuTrigger render={<Button variant="ghost" size="icon" />} aria-label="Add files and more" className="size-8 rounded-md">
        <EditorIcons.plus className="size-(--editor-icon-size)" />
      </EditorMenuTrigger>
      <EditorMenuContent side="bottom" align="start" className="w-60">
        <EditorMenuItem icon={<EditorIcons.attach className="size-(--editor-icon-size)" />} onClick={pickFiles}>
          Add files or photos
        </EditorMenuItem>
        {TOOLS.map((tool) => (
          <EditorMenuItem key={tool.label} description={tool.detail} onClick={() => onCommand(tool)}>
            {tool.label}
          </EditorMenuItem>
        ))}
      </EditorMenuContent>
      {picker}
    </EditorMenu>
  );
}

const MODELS = ["Fast", "Smart"];

/** The model and its mode, under the box at its end. */
function ModelMenu() {
  const [model, setModel] = useState(MODELS[0]);
  const [thinking, setThinking] = useState(false);
  return (
    <EditorMenu>
      <EditorMenuTrigger render={<Button variant="ghost" />} aria-label={`Model: ${model}`} className="ml-auto h-7 rounded-md px-2.5 text-muted-foreground">
        {thinking ? `${model} · Thinking` : model}
      </EditorMenuTrigger>
      <EditorMenuContent side="bottom" align="end" className="w-52">
        <EditorMenuRadioGroup value={model} onValueChange={(value) => setModel(value as string)}>
          {MODELS.map((m) => (
            <EditorMenuRadioItem key={m} value={m}>
              {m}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
        <EditorMenuSeparator />
        <EditorMenuCheckboxItem indicator="switch" description="Think longer for harder questions" checked={thinking} onCheckedChange={setThinking}>
          Extended thinking
        </EditorMenuCheckboxItem>
      </EditorMenuContent>
    </EditorMenu>
  );
}

const extension = union(
  composer({ attachments: true }),
  // A long paste goes to the tray as a file.
  composer.pasteAsAttachment(),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  // ↑ in the empty box brings back the last message.
  composer.recallOnArrows(),
  // ⌘B, ⌘I and ⌘E format nothing, and ⌘K is the app's search: the box binds none of them.
  bold.toggle.keys([]),
  italic.toggle.keys([]),
  code.toggle.keys([]),
  linkPopover.edit.keys([]),
  message(TEXT),
  // **bold** and *italic* show their asterisks while the caret is in them.
  markdownMarks({ delimiters: { strong: "**", em: "*" }, show: "at-caret" }),
  // A fence names no language here: the code is highlighted as what it looks like.
  codeHighlights({ highlighter: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme, guessLanguage }),
);

/** A prompt box: Markdown and highlighted code, long pastes as cards, `/` commands and skills, `+`, the model and its mode under it, Stop while a reply streams, and keys left to the app. */
export function PromptBoxDemo() {
  const { sent, reply, streaming, send, stop } = useConversation();
  const docked = sent.length > 0;
  const [tool, setTool] = useState<Command | null>(null);
  return (
    <div className="flex w-full max-w-xl flex-col gap-2">
      {sent.map((m, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
        <Message key={i} variant="bubble" extension={VIEW} content={m.doc} />
      ))}
      {(reply || streaming) && <Message extension={VIEW} markdownSource={reply} streaming={streaming} />}
      <Editor.Root extension={extension}>
        <MessageComposer
          placeholder="How can I help you today?"
          onSend={send}
          streaming={streaming}
          onStop={stop}
          docked={docked}
          upload={blobUpload}
          emoji={false}
        >
          <MessageComposer.Attachments className="basis-full">
            {(attachment) => (attachment.pasted ? <MessageComposer.PastedAttachment icon={null} /> : <MessageComposer.Attachment />)}
          </MessageComposer.Attachments>
          <MessageComposer.Content />
          {/* One layout before and after the first send: + stays at the footer's start. */}
          <MessageComposer.Footer>
            <MessageComposer.Start>
              <AddMenu onCommand={setTool} />
              {tool && <ToolPill tool={tool} onRemove={() => setTool(null)} />}
            </MessageComposer.Start>
            <MessageComposer.End>
              <MessageComposer.Send />
            </MessageComposer.End>
          </MessageComposer.Footer>
          <CommandMenu onCommand={setTool} />
        </MessageComposer>
        {/* In the editor's root with the box, so closing it gives the text its focus back. */}
        <div className="flex px-1.5">
          <ModelMenu />
        </div>
      </Editor.Root>
    </div>
  );
}
