"use client";

import { type CompletionSource, completionSource } from "@editor-components/autocomplete";
import { codeBlock } from "@editor-components/code-block";
import { codeHighlights, cssVariablesTheme } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { composer, type SentMessage } from "@editor-components/composer";
import { keymap, Prec, union } from "@editor-components/core";
import { editLink } from "@editor-components/link-popover";
import { Editor } from "@editor-components/react";
import { useEffect, useRef, useState } from "react";
import { guessLanguage } from "@/components/guess-language";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions, useFilePicker } from "@/components/message-composer";
import { blobUpload } from "@/components/sample-data";
import { AutocompleteMenu } from "@/components/ui/autocomplete-menu";
import type { MenuCompletion } from "@/components/ui/autocomplete-row";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/components/ui/editor-icons";
import { EditorMenu, EditorMenuContent, EditorMenuItem, EditorMenuRadioGroup, EditorMenuRadioItem, EditorMenuTrigger } from "@/components/ui/editor-menu";
import type { EditorView } from "prosemirror-view";
import { StylePortal } from "@/components/ui/style-portal";

// Lists, quotes, code and headings; Tab in code is a tab, and a closing ``` or ↓ at the end leaves it.
const TEXT: MessageOptions = {
  blocks: ["list", "quote", "code", "heading"],
  code: { indentUnit: "\t" },
  leaveCode: union(codeBlock.leaveOnClosingFence(), codeBlock.leaveOnArrowDown()),
};
const VIEW = messageView(TEXT);

const REPLY = "Rename the branch you are on with `git branch -m`:\n\n```\ngit branch -m new-name\n```\n\nThen push it and set its upstream.";

/** The conversation: what you sent, and a reply that streams in a few characters at a time until it ends or is stopped. */
function useConversation() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  const [reply, setReply] = useState("");
  const [streaming, setStreaming] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const stop = () => {
    clearInterval(timer.current);
    setStreaming(false);
  };
  // No reply streams on after the page is left.
  useEffect(() => () => clearInterval(timer.current), []);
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

interface Tool {
  id: string;
  label: string;
  description: string;
}

const TOOLS: Tool[] = [
  { id: "image", label: "Create image", description: "Visualize anything" },
  { id: "research", label: "Deep research", description: "Get a detailed report" },
  { id: "search", label: "Web search", description: "Find real-time news and info" },
];

/** `/` at a line's start or after a space: the tools. A pick takes the query out and turns the tool on. */
const toolCommands =
  (onTool: (tool: Tool) => void): CompletionSource<MenuCompletion> =>
  (context) => {
    const at = context.trigger("/");
    if (!at) return null;
    const options = TOOLS.map((tool) => ({
      label: tool.label,
      detail: tool.description,
      apply: (view: EditorView, _: unknown, from: number, to: number) => {
        view.dispatch(view.state.tr.delete(from, to));
        onTool(tool);
      },
    }));
    return { from: at.from, queryFrom: at.queryFrom, options, validFor: /^[\w ]*$/ };
  };

/** A tool that's on, before the text: a click turns it off. */
function ToolPill({ tool, onRemove }: { tool: Tool; onRemove: () => void }) {
  return (
    <Button variant="ghost" aria-label={`Remove ${tool.label}`} onClick={onRemove} className="h-9 flex-none rounded-full px-3 text-(--editor-muted)">
      {tool.label}
    </Button>
  );
}

const MODELS = ["Instant", "Thinking"];

/** +: files, then the tools. */
function PlusMenu({ onTool }: { onTool: (tool: Tool) => void }) {
  const [pickFiles, picker] = useFilePicker();
  return (
    <EditorMenu>
      <EditorMenuTrigger render={<Button variant="ghost" size="icon" />} aria-label="Add files and more" className="size-9 flex-none rounded-full">
        <EditorIcons.plus className="size-4" />
      </EditorMenuTrigger>
      <EditorMenuContent side="top" align="start" className="w-64">
        <EditorMenuItem icon={<EditorIcons.attach className="size-4" />} onClick={pickFiles}>
          Add photos & files
        </EditorMenuItem>
        {TOOLS.map((tool) => (
          <EditorMenuItem key={tool.id} description={tool.description} onClick={() => onTool(tool)}>
            {tool.label}
          </EditorMenuItem>
        ))}
      </EditorMenuContent>
      {picker}
    </EditorMenu>
  );
}

/** The model, beside Send. */
function ModelMenu() {
  const [model, setModel] = useState(MODELS[0]);
  return (
    <EditorMenu>
      <EditorMenuTrigger render={<Button variant="ghost" />} aria-label={`Model: ${model}`} className="h-9 rounded-full px-3 text-(--editor-muted)">
        {model}
      </EditorMenuTrigger>
      <EditorMenuContent side="top" align="end" className="w-40">
        <EditorMenuRadioGroup value={model} onValueChange={(value) => setModel(value as string)}>
          {MODELS.map((m) => (
            <EditorMenuRadioItem key={m} value={m} closeOnClick>
              {m}
            </EditorMenuRadioItem>
          ))}
        </EditorMenuRadioGroup>
      </EditorMenuContent>
    </EditorMenu>
  );
}

/** The box's extension, made once; `onTool` is a state setter, the same function every render. */
const promptBox = (onTool: (tool: Tool) => void) =>
  union(
    composer({ attachments: true }),
    // A paste of 10,000 characters or more goes to the tray as a file.
    composer.pasteAsAttachment({ minLength: 10000 }),
    composer.sendOnEnter(),
    composer.newLineOnShiftEnter(),
    // ↑ in the empty box brings back the last message.
    composer.recallOnArrows(),
    // ⌘K is the app's search and ⌘E nothing: the box leaves them alone.
    editLink.keys([]),
    Prec.high(keymap.of({ "Mod-e": () => true })),
    completionSource.of(toolCommands(onTool)),
    message(TEXT),
    // A fence names no language here: the code is highlighted as what it looks like.
    codeHighlights({ highlights: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme, guessLanguage }),
  );

/** Step 7: ⌘K and ⌘E go to the app, ↑ brings back the last message, and the text gets a row of its own once it runs past a line. */
export function ChatGPTComposerStep7() {
  const { sent, reply, streaming, send, stop } = useConversation();
  const [tool, setTool] = useState<Tool | null>(null);
  const [extension] = useState(() => promptBox(setTool));
  return (
    <StylePortal style="chatgpt">
      <div data-style="chatgpt" className="style-chatgpt flex w-full max-w-xl flex-col gap-4">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} variant="bubble" extension={VIEW} content={m.doc} />
        ))}
        {(reply || streaming) && <Message extension={VIEW} markdown={reply} streaming={streaming} />}
        <Editor.Root extension={extension}>
          <MessageComposer
            placeholder="Ask anything"
            onSend={send}
            streaming={streaming}
            onStop={stop}
            upload={blobUpload}
            emoji={false}
            className="flex-row flex-wrap items-center"
          >
            <MessageComposer.Attachments className="basis-full">
              {(attachment) => (attachment.pasted ? <MessageComposer.PastedAttachment /> : <MessageComposer.Attachment />)}
            </MessageComposer.Attachments>
            <MessageComposer.Start className="contents">
              <PlusMenu onTool={setTool} />
              {tool && <ToolPill tool={tool} onRemove={() => setTool(null)} />}
            </MessageComposer.Start>
            <MessageComposer.Content className="min-w-0 py-1.5 group-data-multiline/composer:order-first group-data-multiline/composer:basis-full" />
            <MessageComposer.End className="contents">
              <ModelMenu />
              <MessageComposer.Send />
            </MessageComposer.End>
            <AutocompleteMenu trigger="/" aria-label="Tools" />
          </MessageComposer>
        </Editor.Root>
      </div>
    </StylePortal>
  );
}
