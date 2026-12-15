"use client";

import { useChat } from "@ai-sdk/react";
import { defineComposer, type SentAttachment } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { markdownOf } from "@editor-components/markdown";
import { Editor, useEditorState, useEditorView } from "@editor-components/react";
import type { ChatTransport, FileUIPart, UIMessage } from "ai";
import MarkdownIt from "markdown-it";
import type { ReactNode } from "react";
import { defineMessageView, Message } from "@/components/message";
import { MessageComposer, useComposer, useFilePicker } from "@/components/message-composer";
import { mockChatTransport } from "@/components/mock-chat-transport";
import { EditorIcons } from "@/components/ui/editor-icons";
import { cn } from "@/lib/utils";

/** Every turn is drawn with this, and the box writes the same nodes, so a reply copied into it arrives as it was shown. */
const messages = defineMessageView();
const composer = union(defineComposer({ attachments: true }), messages);

const SAMPLE = [
  "Here's a function that runs once the calls **stop**:",
  "",
  "```ts",
  "function debounce<T extends unknown[]>(fn: (...args: T) => void, ms: number) {",
  "  let timer: ReturnType<typeof setTimeout> | undefined;",
  "  return (...args: T) => {",
  "    clearTimeout(timer);",
  "    timer = setTimeout(() => fn(...args), ms);",
  "  };",
  "}",
  "```",
  "",
  "- Each call **cancels** the one before it",
  "- `ms` is how long the calls must stop for",
].join("\n");

/** Streams a canned reply in the browser, so the block runs with no server. */
const sampleTransport = mockChatTransport({ reply: () => SAMPLE });

/** A turn's text: its text parts, in order. */
export const textOf = (message: UIMessage | undefined) => (message?.parts ?? []).flatMap((part) => (part.type === "text" ? [part.text] : [])).join("");

export interface AiChatProps {
  /** Where messages go: `new DefaultChatTransport({ api: "/api/chat" })` for your route. A canned reply by default. */
  transport?: ChatTransport<UIMessage>;
  /** Draws an assistant turn's Markdown; `Message` by default. */
  renderReply?: (markdown: string, streaming: boolean) => ReactNode;
  /** The empty box's hint. Default "Ask anything". */
  placeholder?: string;
  /** On the column of turns and the box; give it a height, and the turns scroll inside it. */
  className?: string;
}

/**
 * A chat over `useChat`: your turns in bubbles, replies streaming in as Markdown, and a message box
 * that sends its text as Markdown, with files, and stops a reply while it comes.
 */
export function AiChat({ transport = sampleTransport, renderReply, placeholder = "Ask anything", className }: AiChatProps) {
  const { messages: turns, sendMessage, status, stop } = useChat({ transport });
  const busy = status === "submitted" || status === "streaming";
  return (
    <Editor.Root extension={composer}>
      <div className={cn("flex min-h-0 flex-col gap-4", className)}>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto">
          {turns.map((turn, i) => {
            const text = textOf(turn);
            if (turn.role === "user") return <UserTurn key={turn.id} text={text} files={turn.parts.filter((part) => part.type === "file")} />;
            const streaming = busy && i === turns.length - 1;
            return (
              <div key={turn.id} className="group/reply flex flex-col gap-1">
                {renderReply ? renderReply(text, streaming) : <Message extension={messages} markdown={text} streaming={streaming} />}
                {!streaming && (
                  <CopyToComposer
                    markdown={text}
                    className="self-start opacity-0 group-hover/reply:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  />
                )}
              </div>
            );
          })}
        </div>
        <ChatComposer placeholder={placeholder} busy={busy} stop={stop} send={sendMessage} />
      </div>
    </Editor.Root>
  );
}

function UserTurn({ text, files }: { text: string; files: FileUIPart[] }) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      {files.length > 0 && (
        <div className="flex flex-wrap justify-end gap-1.5">
          {files.map((file) =>
            file.mediaType.startsWith("image/") ? (
              <img key={file.url} src={file.url} alt={file.filename ?? ""} className="size-16 rounded-lg object-cover" />
            ) : (
              <span key={file.url} className="flex items-center gap-1.5 rounded-lg border border-(--editor-border) px-2 py-1 text-(--editor-muted) text-[13px]">
                <EditorIcons.file className="size-3.5" />
                {file.filename}
              </span>
            ),
          )}
        </div>
      )}
      {text && <Message variant="bubble" extension={messages} markdown={text} />}
    </div>
  );
}

type Send = ReturnType<typeof useChat>["sendMessage"];

function ChatComposer({ placeholder, busy, stop, send }: { placeholder: string; busy: boolean; stop: () => void; send: Send }) {
  const markdown = useEditorState(markdownOf);
  const [pick, picker] = useFilePicker();
  return (
    <MessageComposer
      placeholder={placeholder}
      // Pending until the reply is in, so the box doesn't send over it.
      onSend={async ({ doc, attachments }) => send({ text: markdown.serialize(doc), files: await Promise.all(attachments.map(filePart)) })}
    >
      <MessageComposer.Attachments />
      <MessageComposer.Content />
      <MessageComposer.Footer>
        <MessageComposer.Start>
          <button
            type="button"
            aria-label="Attach files"
            onClick={pick}
            className="inline-flex size-(--editor-send-size) items-center justify-center rounded-editor-send text-(--editor-muted) hover:bg-(--editor-toolbar-hover) hover:text-(--editor-foreground)"
          >
            <EditorIcons.plus className="size-4" />
          </button>
          {picker}
        </MessageComposer.Start>
        <MessageComposer.End>
          {busy ? (
            <button
              type="button"
              aria-label="Stop"
              onClick={stop}
              className="inline-flex size-(--editor-send-size) items-center justify-center rounded-editor-send bg-editor-send-background text-editor-send-foreground"
            >
              <span className="size-2.5 rounded-[2px] bg-current" />
            </button>
          ) : (
            <MessageComposer.Send />
          )}
        </MessageComposer.End>
      </MessageComposer.Footer>
    </MessageComposer>
  );
}

/** An attachment as the AI SDK sends a file: where its upload put it, or the file itself as a data URL. */
async function filePart({ file, src, type, name }: SentAttachment): Promise<FileUIPart> {
  const url =
    src ??
    (await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    }));
  return { type: "file", mediaType: type, filename: name, url };
}

// GitHub's Markdown as HTML, tables kept: the box's own Markdown reads only the nodes it has.
const html = MarkdownIt({ linkify: true });

/**
 * Puts a reply in the message box as nodes: its lists, quotes and code. Inside `AiChat`. The reply goes
 * in as a paste of its HTML, so the box's paste rules read it, and a table, which the box has no node
 * for, arrives as a Markdown table, as a pasted one does.
 */
export function CopyToComposer({ markdown: reply, className }: { markdown: string; className?: string }) {
  const view = useEditorView();
  const { clear, focus } = useComposer();
  return (
    <button
      type="button"
      onClick={() => {
        if (!view) return;
        clear();
        view.pasteHTML(html.render(reply));
        focus();
      }}
      className={cn(
        "inline-flex h-7 items-center gap-1 rounded-md px-2 text-(--editor-muted) text-[13px] transition-opacity hover:bg-(--editor-toolbar-hover) hover:text-(--editor-foreground)",
        className,
      )}
    >
      <EditorIcons.copy className="size-3.5" />
      Copy to composer
    </button>
  );
}
