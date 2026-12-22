"use client";

import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions } from "@/components/message-composer";
import { StylePortal } from "@/components/ui/style-portal";

// What a message holds, in the box and once sent: `*bold*` and `_italic_` as chat apps write them.
const TEXT: MessageOptions = { inlineSyntax: "chat" };
const VIEW = messageView(TEXT);

const extension = union(
  // Enter sends, Shift+Enter starts a line, and Enter in a list starts the next item.
  composer(),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  composer.continueListOnSend(),
  message(TEXT),
);

/** The box. */
function Box({ onSend }: { onSend: (message: SentMessage) => void }) {
  return (
    <MessageComposer placeholder="Message #general" onSend={onSend}>
      <MessageComposer.Content className="min-h-[38.5px] py-2" />
      <MessageComposer.Footer className="p-1.5">
        <MessageComposer.End>
          <MessageComposer.Send aria-label="Send now" />
        </MessageComposer.End>
      </MessageComposer.Footer>
    </MessageComposer>
  );
}

/** Step 1: a message box: Enter sends, Shift+Enter starts a line, and `*bold*` is bold. */
export function SlackComposerStep1() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  return (
    <StylePortal style="slack">
      <div data-style="slack" className="style-slack flex w-full max-w-xl flex-col gap-3">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} extension={VIEW} content={m.doc} />
        ))}
        <Editor.Root extension={extension}>
          <Box onSend={(m) => setSent((all) => [...all, m])} />
        </Editor.Root>
      </div>
    </StylePortal>
  );
}
