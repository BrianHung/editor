"use client";

import { codeBlock } from "@editor-components/code-block";
import { codeHighlights, cssVariablesTheme } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { useEffect, useRef, useState } from "react";
import { guessLanguage } from "@/components/guess-language";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions } from "@/components/message-composer";
import { blobUpload } from "@/components/sample-data";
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

const extension = union(
  composer({ attachments: true }),
  // A paste of 10,000 characters or more goes to the tray as a file.
  composer.pasteAsAttachment({ minLength: 10000 }),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  message(TEXT),
  // A fence names no language here: the code is highlighted as what it looks like.
  codeHighlights({ highlights: () => import("@pierre/highlights"), loadLanguage, theme: cssVariablesTheme, guessLanguage }),
);

/** Step 4: a long paste becomes a file, shown as a card above the text. */
export function ChatGPTComposerStep4() {
  const { sent, reply, streaming, send, stop } = useConversation();
  return (
    <StylePortal style="chatgpt">
      <div data-style="chatgpt" className="style-chatgpt flex w-full max-w-xl flex-col gap-4">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} variant="bubble" extension={VIEW} content={m.doc} />
        ))}
        {(reply || streaming) && <Message extension={VIEW} markdown={reply} streaming={streaming} />}
        <Editor.Root extension={extension}>
          <MessageComposer placeholder="Ask anything" onSend={send} streaming={streaming} onStop={stop} upload={blobUpload}>
            <MessageComposer.Attachments className="basis-full">
              {(attachment) => (attachment.pasted ? <MessageComposer.PastedAttachment /> : <MessageComposer.Attachment />)}
            </MessageComposer.Attachments>
            <MessageComposer.Content />
            <MessageComposer.Footer>
              <MessageComposer.End>
                <MessageComposer.Send />
              </MessageComposer.End>
            </MessageComposer.Footer>
          </MessageComposer>
        </Editor.Root>
      </div>
    </StylePortal>
  );
}
