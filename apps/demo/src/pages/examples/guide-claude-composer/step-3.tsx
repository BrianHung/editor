"use client";

import { codeBlock } from "@editor-components/code-block";
import { composer, type SentMessage } from "@editor-components/composer";
import { union } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import { markdownMarks } from "@editor-components/extensions/markdown-marks";
import { Editor } from "@editor-components/react";
import { useState } from "react";
import { Message, messageView } from "@/components/message";
import { message, MessageComposer, type MessageOptions } from "@/components/message-composer";
import { blobUpload } from "@/components/sample-data";
import { StylePortal } from "@/components/ui/style-portal";

const TEXT: MessageOptions = {
  blocks: ["list", "quote", "code"],
  // ``` and a space (or ```lang and Shift+Enter) start a code block with a line after it; Tab leaves the box.
  code: { fenceOn: "space", lineAfterFence: true, indentUnit: null },
  leaveCode: union(codeBlock.leaveOnClosingFence(), codeBlock.leaveOnArrowDown()),
  // One ⌘Z takes back a word.
  history: { group: history.grouping.word },
};
const VIEW = messageView(TEXT);

const extension = union(
  composer({ attachments: true }),
  // A long paste goes to the tray as a file.
  composer.pasteAsAttachment(),
  composer.sendOnEnter(),
  composer.newLineOnShiftEnter(),
  message(TEXT),
  // **bold** and *italic* show their asterisks while the caret is in them.
  markdownMarks({ delimiters: { strong: "**", em: "*" }, show: "at-caret" }),
);

/** Step 3: a long paste becomes a card above the text, its first line and how many lines. */
export function ClaudeComposerStep3() {
  const [sent, setSent] = useState<readonly SentMessage[]>([]);
  return (
    <StylePortal style="claude">
      <div data-style="claude" className="style-claude flex w-full max-w-xl flex-col gap-2">
        {sent.map((m, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: messages only append
          <Message key={i} variant="bubble" extension={VIEW} content={m.doc} />
        ))}
        <Editor.Root extension={extension}>
          <MessageComposer placeholder="How can I help you today?" onSend={(m) => setSent((all) => [...all, m])} upload={blobUpload}>
            <MessageComposer.Attachments className="basis-full">
              {(attachment) => (attachment.pasted ? <MessageComposer.PastedAttachment icon={null} /> : <MessageComposer.Attachment />)}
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
