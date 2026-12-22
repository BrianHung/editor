"use client";

import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions } from "@/components/message-composer";
import { StylePortal } from "@/components/ui/style-portal";

const TEXT: MessageOptions = {};
const VIEW = messageView(TEXT);

const extension = union(composer(), composer.sendOnEnter(), composer.newLineOnShiftEnter(), message(TEXT));

/** Step 1: a prompt box: Enter sends, Shift+Enter starts a line. */
export function ChatGPTComposerStep1() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  return (
    <StylePortal style="chatgpt">
      <div data-style="chatgpt" className="style-chatgpt flex w-full max-w-xl flex-col gap-4">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} variant="bubble" extension={VIEW} content={m.doc} />
        ))}
        <Editor.Root extension={extension}>
          <MessageComposer placeholder="Ask anything" onSend={(m) => setSent((all) => [...all, m])}>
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
