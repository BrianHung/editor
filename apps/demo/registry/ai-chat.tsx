"use client";

import { useChat } from "@ai-sdk/react";
import { composer, type SentAttachment } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { markdownOf, markdownSlice } from "@editor-components/markdown";
import { Editor, useCommand, useEditorState, usePhrase } from "@editor-components/react";
import { useIsomorphicLayoutEffect } from "@editor-components/react/utils";
import { type ChatTransport, type FileUIPart, isTextUIPart, type UIMessage } from "ai";
import { type ComponentProps, type ReactNode, useRef } from "react";
import { messageView, Message } from "@/components/message";
import { MessageComposer, useComposer } from "@/components/message-composer";
import { Button } from "@/components/ui/button";
import { EditorIcons } from "@/lib/editor-icons";
import { cn } from "@/lib/utils";

/** Every turn is drawn with this, and the box writes the same nodes, so a reply copied into it arrives as it was shown. */
const messages = messageView();
const chatBox = union(composer({ attachments: true }), messages);

const textOf = (message: UIMessage) =>
  message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("");

/** How near the end, in pixels, still counts as reading the end, so a streaming reply keeps it in view. */
const END = 32;

export interface AiChatProps extends Omit<ComponentProps<"div">, "children"> {
  /** Where messages go: `new DefaultChatTransport({ api: "/api/chat" })` for your route. */
  transport: ChatTransport<UIMessage>;
  /** Draws an assistant turn's Markdown; `Message` by default. */
  renderReply?: ((markdown: string, streaming: boolean) => ReactNode) | undefined;
  /** The empty box's hint. Default "Ask anything". */
  placeholder?: string | undefined;
}

/**
 * A chat over `useChat`: your turns in bubbles, replies streaming in as Markdown, and a message box
 * that sends its text as Markdown, with files, and stops a reply while it comes. Give it a height,
 * and the turns scroll inside it.
 */
export function AiChat({ transport, renderReply, placeholder, className, ...props }: AiChatProps) {
  const say = usePhrase();
  const { messages: turns, sendMessage, regenerate, status, stop, error } = useChat({ transport });
  const busy = status === "submitted" || status === "streaming";
  const log = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: what scrolls is each change to what the log shows: a streamed chunk, the end of a reply, an error.
  useIsomorphicLayoutEffect(() => {
    if (log.current && atEnd.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, status, error]);
  return (
    <Editor.Root extension={chatBox}>
      <div data-slot="ai-chat" className={cn("flex min-h-0 flex-col gap-4", className)} {...props}>
        <div
          ref={log}
          data-slot="ai-chat-log"
          role="log"
          aria-label={say("Conversation")}
          onScroll={(e) => {
            const el = e.currentTarget;
            atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < END;
          }}
          className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto"
        >
          {turns.map((turn, i) => {
            const text = textOf(turn);
            if (turn.role === "user") return <UserTurn key={turn.id} text={text} files={turn.parts.filter((part) => part.type === "file")} />;
            const streaming = busy && i === turns.length - 1;
            return (
              <div key={turn.id} data-slot="ai-chat-reply" className="group/reply flex flex-col gap-1">
                {renderReply ? renderReply(text, streaming) : <Message extension={messages} markdownSource={text} streaming={streaming} />}
                {!streaming && text && (
                  <CopyToComposer
                    markdown={text}
                    className="self-start opacity-0 group-hover/reply:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  />
                )}
              </div>
            );
          })}
          {error && (
            <div data-slot="ai-chat-error" role="alert" className="flex items-center gap-2 text-muted-foreground text-sm">
              {say("Something went wrong.")}
              <Button variant="ghost" size="sm" onClick={() => regenerate()}>
                {say("Try again")}
              </Button>
            </div>
          )}
        </div>
        <ChatComposer placeholder={placeholder ?? say("Ask anything")} busy={busy} stop={stop} send={sendMessage} />
      </div>
    </Editor.Root>
  );
}

function UserTurn({ text, files }: { text: string; files: FileUIPart[] }) {
  return (
    <div data-slot="ai-chat-turn" className="flex flex-col items-end gap-1.5">
      {files.length > 0 && (
        <div className="flex flex-wrap justify-end gap-1.5">
          {files.map((file, i) =>
            file.mediaType.startsWith("image/") ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: a turn's files don't move, and the same file can be sent twice.
              <img key={i} src={file.url} alt={file.filename ?? ""} className="size-16 rounded-lg object-cover" />
            ) : (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: as above.
                key={i}
                className="cn-ai-chat-user-turn flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-muted-foreground text-xs"
              >
                <EditorIcons.file className="size-(--editor-icon-size-sm)" />
                {file.filename}
              </span>
            ),
          )}
        </div>
      )}
      {text && <Message variant="bubble" extension={messages} markdownSource={text} />}
    </div>
  );
}

type Send = ReturnType<typeof useChat>["sendMessage"];

function ChatComposer({ placeholder, busy, stop, send }: { placeholder: string; busy: boolean; stop: () => void; send: Send }) {
  const markdown = useEditorState(markdownOf);
  return (
    <MessageComposer
      placeholder={placeholder}
      // While a reply streams, Send turns into Stop, which calls `stop`.
      streaming={busy}
      onStop={stop}
      // Pending until the reply is in, so the box doesn't send over it.
      onSend={async ({ doc, attachments }) => send({ text: markdown.serialize(doc), files: await Promise.all(attachments.map(filePart)) })}
    >
      <MessageComposer.Attachments />
      <MessageComposer.Content />
      <MessageComposer.Footer>
        <MessageComposer.Start>
          <MessageComposer.Attach />
        </MessageComposer.Start>
        <MessageComposer.End>
          <MessageComposer.Send />
        </MessageComposer.End>
      </MessageComposer.Footer>
    </MessageComposer>
  );
}

/** An attachment as the AI SDK sends a file: where its upload put it, or the file itself as a data URL. */
export async function filePart({ file, src, type, name, preview }: SentAttachment): Promise<FileUIPart> {
  if (preview) URL.revokeObjectURL(preview);
  const url =
    src ??
    (await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(reader.error));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    }));
  return { type: "file", mediaType: type, filename: name, url };
}

/**
 * Puts a reply in the message box as a paste of its Markdown is: its lists, quotes and code as nodes,
 * a table as its Markdown. In an empty box it is the draft; otherwise it goes in at the cursor. Inside `AiChat`.
 */
export function CopyToComposer({
  markdown: reply,
  className,
  onClick,
  ...props
}: ComponentProps<typeof Button> & {
  /** The reply's Markdown, put into the box. */
  markdown: string;
}) {
  const run = useCommand();
  const { focus } = useComposer();
  const say = usePhrase();
  return (
    <Button
      data-slot="ai-chat-copy"
      variant="ghost"
      size="sm"
      className={cn("text-muted-foreground transition-opacity", className)}
      onClick={(event) => {
        onClick?.(event);
        run((state, dispatch) => (dispatch?.(state.tr.replaceSelection(markdownSlice(state, reply)).scrollIntoView()), true));
        focus();
      }}
      {...props}
    >
      <EditorIcons.copy />
      {say("Copy to composer")}
    </Button>
  );
}
